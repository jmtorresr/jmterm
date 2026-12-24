const { test, expect, _electron: electron } = require('@playwright/test')
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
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

const clip = (app, text) => app.evaluate(({ clipboard }, text) => clipboard.writeText(text), text)
const readClip = app => app.evaluate(({ clipboard }) => clipboard.readText())
const screen = page => page.evaluate(() => {
  const buffer = window.refs.get('term-' + window.store.activeTabId).term.buffer.active
  return Array.from({ length: buffer.length }, (_, i) => buffer.getLine(i).translateToString(true)).join('\n')
})
const dialog = page => page.locator('.custom-modal-wrap')
async function pick (page, name) {
  await page.locator('.simple-menu').click()
  await page.locator('.ant-dropdown-menu-submenu-title', { hasText: 'Copiar y pegar' }).hover()
  await page.getByText(name, { exact: true }).click()
  await expect(page.locator('.ant-dropdown:visible')).toHaveCount(0)
}

test('copy by selecting, paste with right click, and the question for several lines', async () => {
  await withApp(async (page, app) => {
    await simple(page)
    await connect(page, 'nas')
    const terminal = page.locator('.session-current .xterm-screen, .term-wrap:not(.terminal-not-active) .xterm-screen').first()
    const menu = page.locator('.ant-dropdown:visible')
    // off until chosen
    await clip(app, 'sin-tocar')
    await page.evaluate(() => window.refs.get('term-' + window.store.activeTabId).term.selectAll())
    await page.waitForTimeout(300)
    expect(await readClip(app)).toBe('sin-tocar')
    await page.evaluate(() => window.refs.get('term-' + window.store.activeTabId).term.clearSelection())

    await pick(page, 'Copiar al seleccionar texto')
    await pick(page, 'Pegar con clic derecho')
    await clip(app, 'echo uno-derecho')
    await terminal.click({ button: 'right', position: { x: 200, y: 200 } })
    await expect.poll(() => screen(page)).toContain('echo uno-derecho')
    await expect(page.locator('.ant-dropdown:visible')).toHaveCount(0)
    await expect(dialog(page)).toHaveCount(0)
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await screen(page)).split('uno-derecho').length).toBeGreaterThan(2)

    // a real drag copies what it covers
    await page.evaluate(() => {
      const { term } = window.refs.get('term-' + window.store.activeTabId)
      term.reset()
      return new Promise(resolve => term.write('COPIAME\r\n', resolve))
    })
    const box = await terminal.boundingBox()
    await page.mouse.move(box.x + 1, box.y + 8)
    await page.mouse.down()
    await page.mouse.move(box.x + 300, box.y + 8, { steps: 5 })
    await page.mouse.up()
    await expect.poll(() => readClip(app)).toContain('COPIAME')

    // the menu is still there with Shift
    await terminal.click({ button: 'right', modifiers: ['Shift'], position: { x: 200, y: 200 } })
    await expect(page.locator('.ant-dropdown-menu-item:visible').first()).toBeVisible()
    await shot(page, 'shift-menu')
    await page.waitForTimeout(400)
    await page.mouse.click(box.x + 600, box.y + 400)
    await expect(menu).toHaveCount(0)
    await terminal.click({ button: 'right', modifiers: ['Shift'], position: { x: 200, y: 200 } })
    await expect(menu).toHaveCount(1)

    // several lines ask first: cancel sends nothing, accept sends them
    await clip(app, 'echo linea-a\r\necho linea-b\r\n')
    await terminal.click({ button: 'right', position: { x: 200, y: 200 } })
    await expect(dialog(page)).toContainText('¿Pegar 2 líneas?')
    // and it closes the menu that was open
    await expect(menu).toHaveCount(0)
    await expect(dialog(page)).toContainText('linea-b')
    await shot(page, 'paste-lines')
    await dialog(page).locator('.custom-modal-cancel-btn').click()
    await page.waitForTimeout(400)
    expect(await screen(page)).not.toContain('linea-a')
    for (const keys of ['Control+V', 'Shift+Insert']) {
      await page.evaluate(() => window.refs.get('term-' + window.store.activeTabId).term.focus())
      await page.keyboard.press(keys)
      await expect(dialog(page)).toHaveCount(1)
      await dialog(page).locator('.custom-modal-cancel-btn').click()
      await expect(dialog(page)).toHaveCount(0)
      expect(await screen(page)).not.toContain('linea-a')
    }
    await terminal.click({ button: 'right', position: { x: 200, y: 200 } })
    // what was shown is what is sent
    await expect(dialog(page)).toHaveCount(1)
    await clip(app, 'otra-cosa')
    await dialog(page).locator('.custom-modal-ok-btn').click()
    await expect.poll(() => screen(page)).toContain('linea-b')
    expect(await screen(page)).not.toContain('otra-cosa')

    // one line with its line break is not asked, nor is anything once it is off
    await clip(app, 'echo sola\n')
    await terminal.click({ button: 'right', position: { x: 200, y: 200 } })
    await expect.poll(() => screen(page)).toContain('echo sola')
    await expect(dialog(page)).toHaveCount(0)
    await pick(page, 'Avisar al pegar varias líneas')
    await clip(app, 'echo linea-c\necho linea-d\n')
    await terminal.click({ button: 'right', position: { x: 200, y: 200 } })
    await expect.poll(() => screen(page)).toContain('linea-d')
    await expect(dialog(page)).toHaveCount(0)
    await pick(page, 'Pegar con clic derecho')
    await terminal.click({ button: 'right', position: { x: 200, y: 200 } })
    await expect(page.locator('.ant-dropdown-menu-item:visible').first()).toBeVisible()
  })
})

test('open servers are marked, and the previous sessions come back', async () => {
  await withApp(async page => {
    await simple(page)
    const dot = title => page.locator('.simple-servers .tree-list-row', { hasText: title }).locator('.tree-open')
    await expect(page.locator('.tree-open')).toHaveCount(0)
    await connect(page, 'nas')
    await connect(page, 'proxmox')
    await expect(dot('nas')).toHaveClass(/success/)
    await expect(dot('proxmox')).toHaveClass(/success/)
    await expect(page.locator('.tree-open')).toHaveCount(2)
    await shot(page, 'open-marks')
    const recover = page.locator('.simple-recover')
    await page.locator('.simple-home-button').click()
    await expect(recover).toHaveCount(0)

    // twice: a start without opening anything keeps the list
    for (let i = 0; i < 2; i++) {
      await page.reload()
      await page.waitForFunction(() => window.store?.configLoaded)
      await expect(recover).toContainText('nas, proxmox')
      await page.waitForTimeout(800)
    }
    await shot(page, 'recover')
    await recover.click()
    await expect(recover).toHaveCount(0)
    await expect(dot('nas')).toHaveClass(/success/)
    await expect(dot('proxmox')).toHaveClass(/success/)
    expect(await page.evaluate(() => window.store.tabs.length)).toBe(2)

    // closed one by one: no mark left and nothing to offer
    await page.evaluate(() => { for (const t of [...window.store.tabs]) window.store.delTab(t.id) })
    await expect(page.locator('.tree-open')).toHaveCount(0)
    await page.waitForTimeout(300)
    await page.reload()
    await page.waitForFunction(() => window.store?.configLoaded)
    await expect(page.locator('.simple-home')).toBeVisible()
    await page.waitForTimeout(500)
    await expect(recover).toHaveCount(0)
  })
})

test('settings keep the usual tabs in view, and names are in Spanish', async () => {
  await withApp(async page => {
    await simple(page)
    await page.evaluate(() => window.store.setConfig({ remoteMonitorBarEnabled: true }))
    const folder = page.locator('.simple-servers .tree-item[data-item-id=default]')
    await expect(folder).toContainText('General')
    await connect(page, 'web-01')
    await expect(page.locator('.remote-monitor-item-memory')).toContainText('Mem')
    await expect(page.locator('.remote-monitor-item-disks')).not.toContainText('Disk ')
    await expect(page.locator('.remote-monitor-item-uptime')).toContainText('Activo')
    await page.locator('.remote-monitor-item-memory').hover()
    await expect(page.locator('.ant-popover:visible')).toContainText('Memoria')
    await shot(page, 'monitor')
    await page.mouse.move(600, 300)

    await page.locator('.simple-menu').click()
    await page.locator('.ant-dropdown-menu-item', { hasText: /^Ajustes$/ }).click()
    const tabs = page.locator('.setting-tabs [role=tab]')
    await expect(tabs).toHaveText(['Ajustes', 'Temas', 'Comandos'])
    await expect(page.locator('.setting-wrap')).toContainText('Oscuro')
    await page.waitForTimeout(500)
    await shot(page, 'settings')
    await page.locator('.setting-more').click()
    await expect(page.locator('.ant-dropdown-menu-item:visible')).toHaveCount(5)
    await page.waitForTimeout(300)
    await shot(page, 'settings-more')
    await page.locator('.ant-dropdown-menu-item:visible', { hasText: 'Equipos' }).click()
    await expect(tabs).toHaveText(['Ajustes', 'Temas', 'Comandos', 'Equipos'])
    await expect(page.locator('.setting-tabs-bookmarks .model-bookmark-tree-wrap')).toBeVisible()
    await expect(page.getByRole('radio', { name: 'SSH/SFTP' })).toBeChecked()
    await page.waitForTimeout(400)
    await shot(page, 'settings-servers')
    await tabs.nth(1).click()
    await expect(tabs).toHaveCount(3)
    await page.locator('.close-setting-wrap:visible').click()
    await expect(page.locator('.setting-wrap')).toHaveCount(0)
    // Classic keeps all of them
    await page.evaluate(() => { window.store.setUiMode('classic'); window.store.openSetting() })
    await expect(tabs).toHaveCount(8)
  })
})

// The real mouse: Windows takes it wherever the window can be dragged, even
// under a menu. 2 is the title bar, 1 the contents of the window.
async function hitTest (page, app, locators) {
  const points = []
  for (const locator of locators) {
    const { x, y, width, height } = await locator.boundingBox()
    points.push({ x: x + width / 2, y: y + height / 2 })
  }
  const { handle, places } = await app.evaluate(({ BrowserWindow, screen }, points) => {
    const win = BrowserWindow.getAllWindows()[0]
    const { x, y } = win.getContentBounds()
    const zoom = win.webContents.getZoomFactor()
    return {
      handle: win.getNativeWindowHandle().readBigUInt64LE().toString(),
      places: points.map(p => screen.dipToScreenPoint({ x: Math.round(x + p.x * zoom), y: Math.round(y + p.y * zoom) }))
    }
  }, points)
  const script = `
Add-Type @'
using System; using System.Runtime.InteropServices;
public class W {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
}
'@
[void][W]::SetProcessDPIAware()
${places.map(p => `[W]::SendMessage([IntPtr]${handle}, 0x84, [IntPtr]0, [IntPtr]${((p.y & 0xffff) << 16) | (p.x & 0xffff)}).ToInt64()`).join('\n')}`
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' })
    .trim().split(/\s+/).map(Number)
}

test('the mouse reaches the menus and the close button over the tabs', async () => {
  test.skip(process.platform !== 'win32', 'asks Windows')
  await withApp(async (page, app) => {
    await simple(page)
    await page.locator('.simple-menu').click()
    const entries = page.locator('.ant-dropdown-menu-submenu-title')
    await expect(entries.first()).toBeVisible()
    await page.waitForTimeout(500)
    expect(await hitTest(page, app, [page.locator('.simple-gap'), entries.nth(0), entries.nth(1)])).toEqual([2, 1, 1])
    await page.locator('.ant-dropdown-menu-item', { hasText: /^Ajustes$/ }).click()
    const close = page.locator('.close-setting-wrap:visible')
    await expect(close).toHaveCount(1)
    await page.waitForTimeout(500)
    expect(await hitTest(page, app, [close])).toEqual([1])
  })
})

test('terminals use the bundled MobaFont by default', async () => {
  await withApp(async page => {
    await simple(page)
    await connect(page, 'web-01')
    const state = await page.evaluate(() => {
      const { term } = window.refs.get('term-' + window.store.activeTabId)
      const face = [...document.fonts].find(f => f.family.includes('MobaFont'))
      const context = document.createElement('canvas').getContext('2d')
      context.font = term.options.fontSize + 'px MobaFont'
      return {
        family: term.options.fontFamily,
        status: face?.status,
        off: Math.abs(term.dimensions.css.cell.width - context.measureText('W').width)
      }
    })
    expect(state.family).toMatch(/^MobaFont,/)
    expect(state.status).toBe('loaded')
    // measured with it, not with the one behind
    expect(state.off).toBeLessThan(0.6)
    await shot(page, 'font')
  })
})
