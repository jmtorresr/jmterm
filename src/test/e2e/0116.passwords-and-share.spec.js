const { test, expect, _electron: electron } = require('@playwright/test')
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const { currentTestOptions } = require('./common/launch-options')
const { widgetRun } = require('../../app/widgets/widget-ssh-server')

const password = 'shared-fixture'

function freePort () {
  return new Promise(resolve => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })
}

async function withApp (fn) {
  const root = test.info().outputPath('share')
  fs.mkdirSync(root, { recursive: true })
  fs.writeFileSync(path.join(root, 's5700-v200.cc'), 'firmware')
  const port = await freePort()
  const server = widgetRun({ host: '127.0.0.1', port, username: 'admin', password, directory: root, enableShell: true })
  await server.start()
  const app = await electron.launch(currentTestOptions())
  let page
  try {
    page = await app.firstWindow()
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.waitForFunction(() => window.store?.configLoaded &&
      window.refs.get('term-' + window.store.activeTabId)?.attachAddon?.hasReceivedInitialData)
    await page.evaluate(({ port }) => {
      const { store } = window
      store.setConfig({ language: 'es_es' })
      const server = (id, extra) => ({ id, title: id, type: 'ssh', host: '127.0.0.1', port, username: 'admin', enableSsh: true, ...extra })
      store.addItems([server('sw-01', { password: 'old', configVendor: 'huawei' }), server('sw-02', { password: 'old' }),
        server('con-llave', { password: 'old', privateKeyPath: '~/.ssh/id' })], 'bookmarks')
      store.addBookmarkGroup({ id: 'red', title: 'Red', bookmarkIds: ['sw-01', 'sw-02', 'con-llave'] })
    }, { port })
    await page.evaluate(() => window.store.setUiMode('simple'))
    await fn(page, { root, port, app })
    expect(errors).toEqual([])
  } catch (err) {
    await page?.screenshot({ path: test.info().outputPath('failed.png') })
    throw err
  } finally {
    await app.close().catch(() => {})
    await server.stop()
  }
}

const shot = (page, name) => page.screenshot({ path: test.info().outputPath(name + '.png') })

async function openFromMenu (page, name) {
  await page.locator('.simple-menu').click()
  await page.getByRole('menuitem', { name }).click()
}

const auth = (page, id) => page.evaluate(id => {
  const { profile, authType, password } = window.store.bookmarks.find(b => b.id === id)
  return { profile, authType, password }
}, id)

test('one saved password opens many servers and changes in one place', () => withApp(async page => {
  await openFromMenu(page, 'Contraseñas')
  const win = page.locator('.saved-passwords')
  // the server with its own key is not in the group
  const loose = win.locator('.pass-row', { hasText: 'sw-01, sw-02' })
  await expect(loose).toContainText('2 servidores')
  await shot(page, 'vacia')
  await loose.getByRole('button', { name: 'Guardar con nombre' }).click()
  await win.getByLabel('Nombre', { exact: true }).fill('Switches')
  await shot(page, 'editor')
  await win.getByRole('button', { name: 'Guardar', exact: true }).click()
  const row = win.locator('.pass-row', { hasText: 'Switches' })
  await expect(row).toContainText('admin · 2 servidores')
  expect(await auth(page, 'sw-01')).toMatchObject({ authType: 'profiles', password: '' })
  await row.getByRole('button', { name: 'Editar Switches' }).click()
  await win.getByLabel('Contraseña', { exact: true }).fill(password)
  await win.getByRole('button', { name: 'Guardar', exact: true }).click()
  await shot(page, 'guardada')
  expect(await page.evaluate(() => document.querySelector('.saved-passwords').textContent)).not.toContain(password)
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.store.onSelectBookmark('sw-02'))
  // the server of the test has a key of its own, asked for the first time
  await page.locator('.custom-modal-wrap button', { hasText: 'Trust and Save' }).click()
  await expect.poll(() => page.evaluate(() => window.store.tabs.find(t => t.srcId === 'sw-02')?.status)).toBe('success')

  // in the form of a new session
  await page.locator('.simple-new').click()
  await page.getByRole('menuitem', { name: /SSH$/ }).click()
  const form = page.locator('.simple-form')
  await form.locator('#ssh-form_authType').getByText('Contraseña guardada').click()
  await form.locator('#ssh-form_profile').click()
  await expect(page.locator('.ant-select-item-option', { hasText: 'Switches' })).toBeVisible()
  await shot(page, 'formulario')
  await page.getByRole('button', { name: 'Administrar contraseñas' }).click()
  await expect(win).toBeVisible()
  await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0)
  // deleting it leaves the servers working
  await row.getByRole('button', { name: /^(Borrar|Eliminar) Switches$/ }).click()
  await page.locator('.ant-popconfirm').getByRole('button', { name: /^(Borrar|Eliminar)$/ }).click()
  await expect(row).toHaveCount(0)
  expect(await auth(page, 'sw-01')).toEqual({ profile: '', authType: 'password', password })
}))

test('turns a folder on for the devices and off again', () => withApp(async (page, { root, app }) => {
  await app.evaluate(({ dialog }, root) => {
    dialog.showOpenDialogSync = () => [root]
  }, root)
  await openFromMenu(page, 'Enviar archivos a un equipo')
  const win = page.locator('.share-files')
  await expect(win.getByRole('button', { name: 'Encender' })).toBeDisabled()
  await win.locator('.share-folder').click()
  await expect(win.locator('.share-folder')).toContainText('share')
  await win.getByRole('spinbutton').fill(String(await freePort()))
  await win.getByText('Dejar que los equipos').click()
  await shot(page, 'apagado')
  await win.getByRole('button', { name: 'Encender' }).click()
  await expect(win.locator('.share-on')).toContainText('TFTP')
  await win.getByRole('combobox', { name: 'Marca' }).click()
  await page.locator('.ant-select-item-option', { hasText: 'Huawei' }).click()
  await expect(win.locator('.share-command code').first()).toHaveText(/^tftp [\d.]+ get s5700-v200\.cc$/)
  await expect(win.locator('.share-command code').nth(1)).toHaveText(/put vrpcfg\.zip$/)
  await shot(page, 'encendido')
  await page.keyboard.press('Escape')
  await expect(page.locator('.simple-share')).toContainText('TFTP')
  await page.locator('.simple-share').click()
  await win.getByRole('button', { name: 'Apagar' }).click()
  await expect(win.getByRole('button', { name: 'Encender' })).toBeVisible()
  await expect(page.locator('.simple-share')).toHaveCount(0)
}))
