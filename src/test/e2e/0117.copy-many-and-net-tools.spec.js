const { test, expect, _electron: electron } = require('@playwright/test')
const net = require('node:net')
const { Server, utils } = require('@electerm/ssh2')
const { currentTestOptions } = require('./common/launch-options')

const good = 'fixture'

// a switch that notes what is typed on it and how many sessions it had at once
function startSwitch (name) {
  const device = { name, typed: [], open: 0, most: 0, config: ['hostname ' + name, '!', ...Array.from({ length: 30 }, (_, i) => ` line ${i}`), 'end'] }
  const key = utils.generateKeyPairSync('ed25519').private
  const server = new Server({ hostKeys: [key] }, client => {
    client.on('error', () => {})
    client.on('close', () => { device.open-- })
    device.most = Math.max(device.most, ++device.open)
    client.on('authentication', ctx => ctx.method === 'password' && ctx.password === good ? ctx.accept() : ctx.reject(['password']))
    client.on('session', accept => {
      const session = accept()
      session.on('pty', ok => ok?.())
      session.on('shell', ok => {
        const stream = ok()
        let line = ''
        // a banner that looks like a prompt, and a slow one after it
        stream.write('##########\r\n')
        setTimeout(() => stream.write('Bienvenido\r\n' + name + '#'), 500)
        stream.on('data', data => {
          for (const c of data.toString()) {
            if (c !== '\r') {
              line += c
              stream.write(c)
              continue
            }
            device.typed.push(line)
            stream.write('\r\n')
            if (line === 'show running-config') stream.write(device.config.join('\r\n') + '\r\n')
            stream.write(name + '#')
            line = ''
          }
        })
      })
    })
  })
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => {
    device.port = server.address().port
    device.stop = () => server.close()
    resolve(device)
  }))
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
  const devices = await Promise.all(['sw-01', 'sw-02', 'sw-03', 'sw-04'].map(startSwitch))
  const off = await freePort()
  const app = await electron.launch(currentTestOptions())
  const page = await app.firstWindow()
  try {
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.waitForFunction(() => window.store?.configLoaded &&
      window.refs.get('term-' + window.store.activeTabId)?.attachAddon?.hasReceivedInitialData)
    await page.evaluate(({ ports, off, good }) => {
      const { store } = window
      store.setConfig({ language: 'es_es' })
      const item = (id, port, extra) => ({ id, title: id, type: 'ssh', host: '127.0.0.1', port, username: 'admin', password: good, enableSsh: true, enableSftp: true, configVendor: 'cisco', ...extra })
      store.addItems([item('sw-01', ports[0]), item('sw-02', ports[1]), item('sw-03', ports[2], { configVendor: undefined }),
        item('sw-04', ports[3], { password: 'wrong' }), item('sw-05', off)], 'bookmarks')
      store.addBookmarkGroup({ id: 'dentro', title: 'Piso 2', level: 2, bookmarkIds: ['sw-04', 'sw-05'] })
      store.addBookmarkGroup({ id: 'red', title: 'Switches', bookmarkIds: ['sw-01', 'sw-02', 'sw-03'], bookmarkGroupIds: ['dentro'] })
      store.expandedKeys = ['red']
      store.setUiMode('simple')
    }, { ports: devices.map(d => d.port), off, good })
    await fn(page, devices)
    expect(errors).toEqual([])
  } catch (err) {
    await page.screenshot({ path: test.info().outputPath('failed.png') })
    throw err
  } finally {
    await app.close()
    devices.forEach(d => d.stop())
  }
}

const shot = (page, name) => page.screenshot({ path: test.info().outputPath(name + '.png') })

test('copies the configuration of a folder and says what changed', async () => {
  test.setTimeout(120000)
  await withApp(async (page, devices) => {
    const before = await page.evaluate(() => ({ tabs: window.store.tabs.map(t => t.id), active: window.store.activeTabId, history: window.store.history.length }))
    await page.locator('.simple-servers .tree-item', { hasText: 'Switches' }).click({ button: 'right' })
    await page.locator('.ant-dropdown-menu-item', { hasText: 'Copiar la configuración de varios' }).click()
    const box = page.locator('.copy-many')
    const row = name => box.locator('.many-device', { hasText: name })
    await expect(box.locator('.many-device')).toHaveCount(5)
    const start = box.locator('.many-start')
    await expect(start).toHaveText('Copiar 4')
    await expect(row('sw-03').getByRole('checkbox')).toBeDisabled()
    await box.locator('.many-brand').click()
    await page.keyboard.type('Cisco IOS')
    await page.keyboard.press('Enter')
    await expect(start).toHaveText('Copiar 5')
    await shot(page, 'before')

    // nobody accepted the keys of these devices: nothing is trusted alone
    await start.click()
    for (const id of ['sw-01', 'sw-02', 'sw-03', 'sw-04']) await expect(row(id)).toContainText('primera vez', { timeout: 20000 })
    await expect(row('sw-05')).toContainText('No se pudo conectar', { timeout: 20000 })
    await expect(page.locator('button', { hasText: 'Trust and Save' })).toHaveCount(0)
    expect(devices.flatMap(d => d.typed)).toEqual([])
    await expect(start).toBeVisible()

    // accept them by hand
    await box.locator('.custom-modal-close').click()
    for (const id of ['sw-01', 'sw-02', 'sw-03', 'sw-04']) {
      await page.evaluate(id => window.store.openBookmarks([id]), id)
      await page.locator('button', { hasText: 'Trust and Save' }).click()
      if (id === 'sw-04') {
        await expect(page.locator('.custom-modal-wrap input[type=password]')).toBeVisible()
        await page.locator('.custom-modal-wrap button', { hasText: /cancel/i }).first().click()
      } else await expect.poll(() => page.evaluate(() => window.store.currentTab?.status)).toBe('success')
      await page.evaluate(id => window.store.removeTabs({ srcId: id }), id)
    }
    await expect.poll(() => devices.map(d => d.open).join('')).toBe('0000')
    // one that is open is not opened again
    await page.evaluate(() => window.store.openBookmarks(['sw-02']))
    await expect.poll(() => page.evaluate(() => window.store.currentTab?.status)).toBe('success')
    await page.waitForTimeout(1500)
    const active = await page.evaluate(() => window.store.activeTabId)
    devices.forEach(d => { d.most = d.open })

    await page.locator('.simple-menu').click()
    await page.getByRole('menuitem', { name: 'Copiar la configuración de varios' }).click()
    await box.locator('.many-group').click()
    await page.locator('.ant-select-item-option', { hasText: 'Switches (5)' }).click()
    await start.click()
    await expect(row('sw-01')).toContainText('Leyendo', { timeout: 20000 }).catch(() => {})
    await shot(page, 'running')
    for (const id of ['sw-01', 'sw-02', 'sw-03']) await expect(row(id)).toContainText('Primera copia guardada', { timeout: 30000 })
    await expect(row('sw-04')).toContainText('Rechazó la contraseña', { timeout: 20000 })
    await expect(box.locator('.many-summary')).toHaveText('3 copiados por primera vez · 2 con error', { timeout: 20000 })
    for (const d of devices.slice(0, 3)) expect(d.typed).toEqual(['terminal length 0', 'show running-config'])
    expect(devices[1].most).toBe(1)
    expect(await page.evaluate(() => window.store.listConfigCopies('sw-03').then(l => l[0].text))).toBe(devices[2].config.join('\n'))
    // it leaves every device, and the open session where it was
    await expect.poll(() => devices.map(d => d.open).join('')).toBe('0100')
    expect(await page.evaluate(() => [window.store.activeTabId, window.store.tabs.some(t => t.unattended)])).toEqual([active, false])

    devices[0].config[5] = ' line changed'
    await start.click()
    await expect(row('sw-01')).toContainText('2 líneas cambiadas', { timeout: 30000 })
    await expect(row('sw-02')).toContainText('Sin cambios', { timeout: 30000 })
    await expect(box.locator('.many-summary')).toHaveText('1 con cambios · 2 sin cambios · 2 con error', { timeout: 20000 })
    await shot(page, 'after')
    await row('sw-01').getByRole('button', { name: 'Ver' }).click()
    await expect(page.locator('.config-copies .added')).toHaveText('+  line changed')
    await shot(page, 'see')
    await page.locator('.custom-modal-close').last().click()

    // cancel half way
    await start.click()
    await box.locator('.custom-modal-close').click()
    await expect(box).toBeVisible()
    await box.locator('.many-cancel').click()
    await expect(start).toBeEnabled({ timeout: 10000 })
    await expect.poll(() => page.evaluate(() => window.store.tabs.some(t => t.unattended))).toBe(false)
    await box.locator('.custom-modal-close').click()
    await expect(box).toHaveCount(0)
    expect(await page.evaluate(ids => ids.every(id => window.store.tabs.some(t => t.id === id)), before.tabs)).toBe(true)
  })
})

test('pings, checks ports and follows the route', async () => {
  await withApp(async (page, devices) => {
    await page.locator('.simple-servers .tree-item', { hasText: 'sw-01' }).click({ button: 'right' })
    await page.locator('.ant-dropdown-menu-item', { hasText: 'Ping y puertos' }).click()
    const box = page.locator('.net-tools')
    const tab = async name => {
      await box.getByRole('tab', { name, exact: true }).click()
      return box.getByRole('tabpanel')
    }
    const ping = await tab('Ping')
    await expect(ping.locator('textarea').first()).toHaveValue('127.0.0.1')
    await ping.locator('textarea').first().fill('127.0.0.1-3 10.0.0')
    await ping.getByRole('button', { name: 'Hacer ping' }).click()
    await expect(ping.locator('.ant-alert')).toContainText('«10.0.0» no es')
    await ping.locator('textarea').first().fill('127.0.0.1-3')
    await ping.getByRole('button', { name: 'Hacer ping' }).click()
    await expect(ping).toContainText('Responden 3 de 3')
    await expect(ping.locator('.net-line').first()).toContainText('0 de 2 perdidos')
    await shot(page, 'ping')
    await ping.getByRole('button', { name: 'Parar' }).click()

    const ports = await tab('Puertos')
    await ports.getByRole('textbox', { name: 'Puertos' }).fill(String(devices[0].port))
    await ports.getByRole('button', { name: 'Comprobar' }).click()
    await expect(ports).toContainText('1 abiertos, 0 cerrados')
    await expect(ports.locator('.net-line')).toContainText(String(devices[0].port))
    await shot(page, 'ports')

    const route = await tab('Ruta')
    await route.getByRole('button', { name: 'Trazar' }).click()
    await expect(route).toContainText('Llegó.')
    await expect(route.locator('.net-line')).toContainText('127.0.0.1')

    const wake = await tab('Encender')
    await wake.getByRole('textbox', { name: 'MAC' }).fill('00:11')
    await wake.getByRole('button', { name: 'Encender' }).click()
    await expect(wake.locator('.ant-alert')).toContainText('no es correcta')
    await shot(page, 'wake')
  })
})
