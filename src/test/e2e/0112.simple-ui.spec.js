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
const count = name => asked.filter(n => n === name).length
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
async function allSections (page) {
  const items = page.locator('.preferences-nav .item-list-unit')
  const total = await items.count()
  expect(total).toBeGreaterThan(2)
  for (let i = 0; i < total; i++) {
    await items.nth(i).click()
    // a section that throws takes the whole window with it, or leaves its error
    await expect(items).toHaveCount(total)
    await expect(page.locator('.setting-col-content')).not.toBeEmpty()
    await expect(page.getByText('TypeError')).toHaveCount(0)
  }
}
const activeSrc = page => page.evaluate(() => window.store.currentTab?.srcId)

async function connect (page, title) {
  await page.locator('.simple-tab-servers').click()
  await server(page, title).locator('.tree-item-title').dblclick()
  await trustHost(page)
  await connected(page, title)
}

test('the interface is chosen in the settings, and Classic is the default', async () => {
  await withApp(async page => {
    await expect(page.locator('.sidebar-bar')).toBeVisible()
    await expect(page.locator('.simple-bar')).toHaveCount(0)
    await page.evaluate(() => window.store.openSetting())
    await page.locator('.setting-ui-mode').getByText('Simple').click()
    await expect(page.locator('#setting-simpleOpenFiles')).toBeVisible()
    await page.evaluate(() => window.store.hideSettingModal())
    await expect(page.locator('.simple-bar')).toBeVisible()
    await expect(page.locator('.sidebar-bar')).toHaveCount(0)
    await expect(page.locator('.simple-tab')).toHaveText(['Equipos', 'Archivos', 'Comandos'])
    // the terminal that was open is still the same one
    expect(await page.evaluate(() => !!window.refs.get('term-' + window.store.activeTabId)?.term)).toBe(true)
    await page.locator('.simple-menu').click()
    await shot(page, 'menu')
    await page.locator('.ant-dropdown-menu-submenu-title', { hasText: 'Apariencia' }).hover()
    await page.getByText('Volver a la interfaz Clásica').click()
    await expect(page.locator('.sidebar-bar')).toBeVisible()
    await expect(page.locator('.simple-bar')).toHaveCount(0)
  })
})

test('the settings open in the Simple interface, with its own option', async () => {
  await withApp(async page => {
    await simple(page)
    await page.locator('.simple-menu').click()
    await page.locator('.ant-dropdown-menu-item', { hasText: 'Ajustes' }).click()
    const option = page.locator('#setting-simpleOpenFiles')
    await option.click()
    await expect(option).toBeChecked()
    expect(await page.evaluate(() => window.store.config.simpleOpenFiles)).toBe(true)
    await shot(page, 'settings')
    await allSections(page)
    await page.locator('.preferences-nav .item-list-unit').first().click()
    // changing the interface with the settings open redraws them
    await page.locator('.setting-ui-mode').getByText('Clásica').click()
    await expect(option).toHaveCount(0)
    await allSections(page)
  })
})

test('only the terminal connects until the files are asked for', async () => {
  await withApp(async page => {
    await simple(page)
    await connect(page, 'nas')
    await expect(page.locator('.simple-tab-servers')).toHaveAttribute('aria-selected', 'true')
    await page.waitForTimeout(1500)
    expect(asked).toEqual(['connection', 'shell'])
    await page.locator('.simple-tab-files').click()
    await expect(page.locator('.simple-files .sftp-item', { hasText: 'notas.txt' })).toBeVisible()
    expect(count('sftp')).toBe(1)
    asked = []
    // a second server, with the panel left on the files
    await page.evaluate(() => window.store.openBookmarks(['proxmox']))
    await trustHost(page)
    await connected(page, 'proxmox')
    await expect(page.locator('.simple-ask-files')).toBeVisible()
    await shot(page, 'ask')
    await page.waitForTimeout(1000)
    expect(asked).toEqual(['connection', 'shell'])
    await page.locator('.simple-ask-files button').click()
    await expect(page.locator('.simple-files .sftp-item', { hasText: 'notas.txt' }).locator('visible=true')).toHaveCount(1)
    expect(count('sftp')).toBe(1)
  })
})

test('with the setting on, double click connects and shows the files of the server', async () => {
  await withApp(async page => {
    await simple(page)
    await page.evaluate(() => window.store.setConfig({ simpleOpenFiles: true }))
    await server(page, 'nas').locator('.tree-item-title').click()
    expect(await activeSrc(page)).toBeFalsy()
    await shot(page, 'servers')
    await connect(page, 'nas')
    expect(await activeSrc(page)).toBe('nas')
    await expect(page.locator('.simple-tab-files')).toHaveAttribute('aria-selected', 'true')
    const file = name => page.locator('.simple-files .sftp-item.real-file-item', { hasText: name })
    await expect(file('notas.txt')).toBeVisible()
    await shot(page, 'files')
    await file('scripts').dblclick()
    await expect(file('limpiar.sh')).toBeVisible()
    // looking at the servers and coming back does not start over
    await page.locator('.simple-tab-servers').click()
    await page.locator('.simple-tab-files').click()
    await expect(file('limpiar.sh')).toBeVisible()
    await expect(page.locator('.simple-status')).toContainText('nas')
    // the terminal fills the window: no toolbar until it is asked for
    await expect(page.locator('.session-current .terminal-control')).toHaveCount(0)
    await page.evaluate(() => window.store.setConfig({ simpleShowTools: true }))
    await expect(page.locator('.session-current .terminal-control')).toBeVisible()
    await page.evaluate(() => window.store.setConfig({ simpleShowTools: false }))
    // hiding the panel gives its width to the terminal
    const width = () => page.locator('.session-current').evaluate(el => el.offsetWidth)
    const before = await width()
    await page.locator('.simple-panel-toggle').click()
    await expect(page.locator('.simple-panel')).toBeHidden()
    await expect.poll(width).toBeGreaterThan(before + 150)
  })
})

test('open sessions keep their files when the interface changes', async () => {
  await withApp(async page => {
    const file = page.locator('.sftp-item.real-file-item', { hasText: 'notas.txt' }).locator('visible=true')
    await page.evaluate(() => window.store.openBookmarks(['nas']))
    await trustHost(page)
    await connected(page, 'nas')
    await simple(page)
    await page.locator('.simple-tab-files').click()
    await expect(file).toHaveCount(1)
    // the file view of Classic becomes the left panel
    await page.evaluate(() => window.store.setUiMode('classic'))
    await page.evaluate(() => { window.store.currentTab.pane = 'fileManager' })
    await expect(file).toHaveCount(1)
    await page.evaluate(() => window.store.setSimplePanelTab('servers'))
    await simple(page)
    await expect(page.locator('.simple-files').getByText('notas.txt')).toBeVisible()
    await expect(page.locator('.session-current .xterm-screen')).toBeVisible()
  })
})

test('nothing is typed on a device that does not say its shell', async () => {
  await withApp(async page => {
    await simple(page)
    await page.evaluate(() => window.store.setConfig({ simpleFollowTerminal: true }))
    await connect(page, 'nas')
    await page.locator('.simple-tab-files').click()
    await expect(page.locator('.simple-files').getByText('notas.txt')).toBeVisible()
    await page.waitForTimeout(3000)
    const screen = await page.evaluate(() => {
      const { active } = window.refs.get('term-' + window.store.activeTabId).term.buffer
      return Array.from({ length: active.length }, (_, i) => active.getLine(i).translateToString(true)).join('\n')
    })
    expect(screen).toContain('>')
    expect(screen).not.toMatch(/eval|PS1|ELECTERM/)
  })
})

test('a server with files only points at them', async () => {
  await withApp(async page => {
    await simple(page)
    await page.evaluate(() => {
      window.store.bookmarks.find(b => b.id === 'nas').enableSsh = false
      window.store.openBookmarks(['nas'])
    })
    await trustHost(page)
    await expect(page.locator('.session-current').getByText('notas.txt')).toBeVisible()
    await page.locator('.simple-tab-files').click()
    await expect(page.locator('.simple-empty')).toContainText('a la derecha')
  })
})

test('ctrl and shift choose several servers', async () => {
  await withApp(async page => {
    const chosen = () => page.locator('.tree-item.selected[data-is-group=false]').evaluateAll(
      l => l.map(d => d.getAttribute('data-item-id')).sort().join())
    const groupOf = id => page.evaluate(id => window.store.bookmarkGroups.filter(g => g.bookmarkIds.includes(id)).map(g => g.id).join(), id)
    const bar = page.locator('.tree-selection-bar')
    await simple(page)
    const ctrl = { modifiers: ['ControlOrMeta'] }
    await server(page, 'nas').click()
    await server(page, 'web-01').click(ctrl)
    expect(await chosen()).toBe('nas,web')
    await expect(bar).toContainText('2 seleccionados')
    await server(page, 'nas').click(ctrl)
    expect(await chosen()).toBe('web')
    // a plain click starts again, shift takes the rows between
    await server(page, 'nas').click()
    await server(page, 'consola').click({ modifiers: ['Shift'] })
    expect(await chosen()).toBe('loc,nas,proxmox')
    await shot(page, 'several')
    await server(page, 'proxmox').click({ modifiers: ['Shift'] })
    expect(await chosen()).toBe('nas,proxmox')
    expect(await page.evaluate(() => window.store.tabs.length)).toBe(1)
    // the menu acts on all of them
    await server(page, 'proxmox').click({ button: 'right' })
    await page.locator('.ant-dropdown-menu-item', { hasText: 'Mover a otra carpeta' }).click()
    await page.locator('.move-item-tree').getByText('Producción').click()
    await page.locator('.custom-modal-wrap .ant-btn-primary').click()
    expect([await groupOf('nas'), await groupOf('proxmox'), await groupOf('loc')]).toEqual(['prod', 'prod', 'casa'])
    // dragging one brings the other
    await server(page, 'nas').dragTo(page.locator('.simple-servers .tree-item[data-item-id=casa]'))
    expect([await groupOf('nas'), await groupOf('proxmox')]).toEqual(['casa', 'casa'])
    await page.keyboard.press('Escape')
    await expect(bar).toHaveCount(0)
    // delete, asked once
    await server(page, 'nas').click()
    await server(page, 'consola').click(ctrl)
    await bar.getByRole('button', { name: 'Borrar' }).click()
    await page.locator('.custom-modal-wrap').getByRole('button', { name: 'Borrar' }).click()
    await expect(server(page, 'nas')).toHaveCount(0)
    await expect(server(page, 'consola')).toHaveCount(0)
    await expect(server(page, 'proxmox')).toHaveCount(1)
    // and connect
    await server(page, 'proxmox').click()
    await server(page, 'web-01').click(ctrl)
    await bar.getByRole('button', { name: 'Conectar' }).click()
    await expect.poll(() => page.evaluate(() => window.store.tabs.map(t => t.title).slice(1).sort().join())).toBe('proxmox,web-01')
  })
})

test('Classic chooses several servers too', async () => {
  await withApp(async page => {
    await page.evaluate(() => { window.store.setOpenedSideBar('bookmarks'); window.store.pinned = true })
    const row = title => page.locator('.tree-item[data-is-group=false]', { hasText: title }).locator('visible=true')
    await row('nas').click({ modifiers: ['ControlOrMeta'] })
    await row('web-01').click({ modifiers: ['ControlOrMeta'] })
    await expect(page.locator('.tree-selection-bar')).toContainText('2 seleccionados')
    expect(await page.evaluate(() => window.store.tabs.length)).toBe(1)
    await shot(page, 'several-classic')
    await page.locator('.tree-selection-bar').getByRole('button', { name: 'Conectar' }).click()
    await expect.poll(() => page.evaluate(() => window.store.tabs.length)).toBe(3)
  })
})

test('the search field filters the list and Enter connects', async () => {
  await withApp(async page => {
    await simple(page)
    await page.locator('.simple-panel-toggle').click()
    await page.keyboard.press('Control+Shift+K')
    await expect(page.locator('.simple-search input')).toBeFocused()
    await page.keyboard.type('prox')
    await expect(page.locator('.simple-panel')).toBeVisible()
    await expect(page.locator('.simple-servers .tree-item[data-is-group=false]')).toHaveCount(1)
    await page.keyboard.press('Enter')
    await trustHost(page)
    await connected(page, 'proxmox')
    expect(await activeSrc(page)).toBe('proxmox')
    await expect(page.locator('.simple-search input')).toHaveValue('')
  })
})

test('right click has the actions of a server and of a folder', async () => {
  await withApp(async page => {
    await simple(page)
    await server(page, 'nas').click({ button: 'right' })
    const item = text => page.locator('.ant-dropdown:not(.ant-dropdown-hidden) .ant-dropdown-menu-item', { hasText: text })
    await expect(item('Conectar')).toBeVisible()
    await shot(page, 'context')
    await item('Duplicar').click()
    await expect(server(page, 'nas')).toHaveCount(2)
    await page.locator('.simple-servers .tree-item[data-item-id=casa]').click({ button: 'right' })
    await item('Marcar como producción').click()
    expect(await page.evaluate(() => window.store.bookmarkGroups.find(g => g.id === 'casa').production)).toBe(true)
    await page.locator('.simple-new').click()
    await page.locator('.ant-dropdown-menu-item', { hasText: 'RDP' }).click()
    await expect(page.locator('.bf-types .ant-radio-button-wrapper-checked')).toContainText(/rdp/i)
  })
})

test('split and type in all, which production has to confirm', async () => {
  await withApp(async page => {
    await simple(page)
    await connect(page, 'nas')
    await connect(page, 'proxmox')
    await page.locator('.simple-split').click()
    expect(await page.evaluate(() => window.store.layout)).toBe('c2')
    await expect(page.locator('.session-batch-active')).toHaveCount(2)
    await expect.poll(() => activeSrc(page)).toBe('proxmox')
    await expect(page.locator('.tabs .tab.active')).toHaveText([/nas/, /proxmox/])
    await page.locator('.simple-broadcast').click()
    await expect(page.locator('.simple-broadcast')).toHaveAttribute('aria-pressed', 'true')
    await shot(page, 'split')
    const sent = () => page.evaluate(() => {
      const { store, refs } = window
      return store.tabs.filter(t => t.host).map(t => {
        const { active } = refs.get('term-' + t.id).term.buffer
        return Array.from({ length: active.length }, (_, i) => active.getLine(i).translateToString(true)).join('\n').includes('hola-a-todas')
      })
    })
    await page.locator('.session-current .xterm-screen').click()
    await page.keyboard.type('echo hola-a-todas')
    await expect.poll(sent).toEqual([true, true])
    // a production server opened now was never agreed to
    await connect(page, 'web-01')
    await expect(page.locator('.simple-broadcast')).toHaveAttribute('aria-pressed', 'false')
    await page.locator('.simple-broadcast').click()
    await expect(page.locator('dialog.production-confirm')).toContainText('web-01')
    await page.locator('dialog.production-confirm .custom-modal-cancel-btn').click()
    await expect(page.locator('.simple-broadcast')).toHaveAttribute('aria-pressed', 'false')
    await page.locator('.simple-split').click()
    expect(await page.evaluate(() => window.store.layout)).toBe('c1')
    await page.evaluate(() => window.store.setTheme('defaultLight'))
    await page.waitForTimeout(400)
    await shot(page, 'light')
    await page.setViewportSize({ width: 760, height: 520 })
    await page.waitForTimeout(400)
    await shot(page, 'small')
  })
})
