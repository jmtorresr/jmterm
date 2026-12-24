const { test, expect, _electron: electron } = require('@playwright/test')
const fs = require('node:fs')
const path = require('node:path')
const { Server, utils } = require('@electerm/ssh2')
const { currentTestOptions } = require('./common/launch-options')

// A switch: prompts, pages, and a pager unless it is turned off
let typed = []
let config = []
function startSwitch () {
  const key = utils.generateKeyPairSync('ed25519').private
  const server = new Server({ hostKeys: [key] }, client => {
    client.on('error', () => {})
    client.on('authentication', ctx => ctx.accept())
    client.on('session', accept => {
      const session = accept()
      session.on('pty', ok => ok?.())
      session.on('shell', ok => {
        const stream = ok()
        const prompt = 'sw-prueba#'
        let line = ''
        let pages = true
        let left = []
        const page = () => {
          const now = left.splice(0, pages ? 20 : Infinity)
          stream.write(now.map(l => l + '\r\n').join(''))
          stream.write(left.length ? ' --More-- ' : prompt)
        }
        stream.write('Bienvenido\r\n' + prompt)
        stream.on('data', data => {
          for (const c of data.toString()) {
            if (left.length) {
              if (c === ' ') {
                stream.write('\b'.repeat(10) + ' '.repeat(10) + '\b'.repeat(10))
                page()
              }
              continue
            }
            if (c !== '\r') {
              line += c
              stream.write(c)
              continue
            }
            stream.write('\r\n')
            typed.push(line)
            if (line === 'show running-config' || line === 'ver todo') {
              left = [...config]
              page()
            } else {
              if (line === 'terminal length 0') pages = false
              else if (line) stream.write("              ^\r\n% Invalid input detected at '^' marker.\r\n")
              stream.write(prompt)
            }
            line = ''
          }
        })
      })
    })
  })
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })))
}

const makeConfig = () => ['hostname sw-prueba', '!',
  ...Array.from({ length: 48 }, (_, i) => [`interface Gi0/${i + 1}`, ` description puesto ${i + 1}`]).flat(), 'end']

async function withSwitch (fn) {
  typed = []
  config = makeConfig()
  const { server, port } = await startSwitch()
  const options = currentTestOptions()
  const app = await electron.launch(options)
  const page = await app.firstWindow()
  try {
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.waitForFunction(() => window.store?.configLoaded &&
      window.refs.get('term-' + window.store.activeTabId)?.attachAddon?.hasReceivedInitialData)
    await page.evaluate(port => {
      const { store } = window
      store.setConfig({ language: 'es_es' })
      store.addItems([{ id: 'sw', title: 'sw-prueba', type: 'ssh', host: '127.0.0.1', port, username: 'admin', password: 'x', enableSsh: true, enableSftp: true }], 'bookmarks')
      store.addBookmarkGroup({ id: 'g', title: 'Switches', bookmarkIds: ['sw'] })
      store.expandedKeys = ['g']
      store.setUiMode('simple')
      store.openBookmarks(['sw'])
    }, port)
    const trust = page.locator('.custom-modal-wrap button', { hasText: 'Trust and Save' })
    await trust.click()
    await expect.poll(() => page.evaluate(() => window.store.currentTab?.status)).toBe('success')
    await expect.poll(() => page.evaluate(() => {
      const { active } = window.refs.get('term-' + window.store.activeTabId).term.buffer
      return active.getLine(active.baseY + active.cursorY).translateToString(true)
    })).toBe('sw-prueba#')
    await fn(page, options)
    expect(errors).toEqual([])
  } catch (err) {
    await page.screenshot({ path: test.info().outputPath('failed.png') })
    throw err
  } finally {
    await app.close()
    server.close()
  }
}

const shot = (page, name) => page.screenshot({ path: test.info().outputPath(name + '.png') })
const pick = async (page, name) => {
  await page.locator('.config-vendor-select').click()
  await page.keyboard.type(name)
  await page.locator('.ant-select-item-option', { hasText: name }).first().click()
}

test('takes, compares and keeps the configuration of a device', async () => {
  await withSwitch(async (page, options) => {
    await page.locator('.simple-copies').click()
    const box = page.locator('.config-copies')
    const take = box.locator('.config-copies-take')
    await expect(take).toBeDisabled()
    expect(typed).toEqual([])
    // a brand whose command this device refuses
    await pick(page, 'Huawei')
    await expect(box.locator('code')).toHaveText(['screen-length 0 temporary', 'display current-configuration'])
    await take.click()
    await expect(box.locator('.ant-alert')).toContainText('no aceptó el comando')
    await expect(box.locator('.config-copy')).toHaveCount(0)
    await shot(page, 'refused')
    typed = []
    await pick(page, 'Cisco IOS')
    await take.click()
    await expect(box.locator('.config-copy')).toHaveCount(1)
    expect(typed).toEqual(['terminal length 0', 'show running-config'])
    expect(await page.evaluate(() => window.store.listConfigCopies('sw').then(l => l[0].text))).toBe(makeConfig().join('\n'))
    // the same again is not another copy
    await take.click()
    await expect(box.locator('.config-copy')).toContainText('Sin cambios el')
    await expect(box.locator('.config-copy')).toHaveCount(1)
    config[21] = ' description impresora'
    await take.click()
    await expect(box.locator('.config-copy')).toHaveCount(2)
    await expect(box.locator('.removed')).toHaveText('-  description puesto 10')
    await expect(box.locator('.added')).toHaveText('+  description impresora')
    await expect(box.locator('h3')).toContainText('2 líneas cambiadas')
    await shot(page, 'compare')
    // on disk it is not readable, and the brand is remembered
    const data = options.env.DATA_PATH || path.join(options.env.APPDATA || '', 'electerm')
    const files = fs.existsSync(data) ? fs.readdirSync(data, { recursive: true }).filter(f => /electerm\.db/.test(f)) : []
    expect(files.length).toBeGreaterThan(0)
    for (const f of files) expect(fs.readFileSync(path.join(data, f)).includes('description puesto 10')).toBe(false)
    expect(await page.evaluate(() => window.store.bookmarksMap.get('sw').configVendor)).toBe('cisco')
    // a backup brings back what is missing and keeps what is here
    expect(await page.evaluate(async () => {
      const { store } = window
      const saved = await store.exportConfigCopies()
      const [first] = await store.listConfigCopies('sw')
      await store.delConfigCopy('sw', first.id)
      await store.importConfigCopies(saved)
      return (await store.listConfigCopies('sw')).length
    })).toBe(2)
  })
})

test('a brand of my own, with the pager on', async () => {
  await withSwitch(async page => {
    await page.locator('.simple-copies').click()
    const box = page.locator('.config-copies')
    await box.getByRole('button', { name: 'Añadir marca' }).click()
    const save = box.locator('.config-vendor-form button[type=submit]')
    await expect(save).toBeDisabled()
    await box.locator('.config-vendor-form input').fill('Marca rara')
    await box.locator('.config-vendor-form textarea').fill('\n ver todo \n')
    await shot(page, 'vendor')
    await save.click()
    await expect(box.locator('.config-vendor-select')).toContainText('Marca rara')
    await box.locator('.config-copies-take').click()
    await expect(box.locator('.config-copy')).toHaveCount(1)
    expect(typed).toEqual(['ver todo'])
    expect(await page.evaluate(() => window.store.listConfigCopies('sw').then(l => l[0].text))).toBe(makeConfig().join('\n'))
    expect(await page.evaluate(() => window.store.config.configVendors.map(v => [v.name, v.commands]))).toEqual([['Marca rara', 'ver todo']])
    await box.getByRole('button', { name: 'editar' }).click()
    await box.locator('.config-vendor-form input').fill('Marca buena')
    await save.click()
    await expect(box.locator('.config-vendor-select')).toContainText('Marca buena')
    await box.locator('.config-copies-vendor').getByRole('button', { name: 'borrar' }).click()
    await page.locator('.ant-popconfirm .ant-btn-primary').click()
    await expect(box.locator('.config-vendor-select')).toContainText('Elige la marca')
    await expect(box.locator('.config-copy')).toHaveCount(1)
    // half a command on the terminal: nothing is typed over it
    await pick(page, 'Cisco IOS')
    await page.evaluate(() => window.refs.get('term-' + window.store.activeTabId).attachAddon._sendData('reloa'))
    await page.waitForTimeout(400)
    typed = []
    await box.locator('.config-copies-take').click()
    await expect(box.locator('.ant-alert')).toContainText('sin nada escrito')
    expect(typed).toEqual([])
    // without a session the copies can still be seen, from the list
    await page.keyboard.press('Escape')
    await page.evaluate(() => window.store.delTab(window.store.activeTabId))
    await page.locator('.simple-servers .tree-item', { hasText: 'sw-prueba' }).click({ button: 'right' })
    await page.locator('.ant-dropdown-menu-item', { hasText: 'Copias de configuración' }).click()
    await expect(box.locator('.config-copy')).toHaveCount(1)
    await expect(box.locator('.config-copies-take')).toBeDisabled()
    await expect(box).toContainText('Conéctate al equipo')
  })
})

test('the small server form saves, edits and shows what is missing', async () => {
  await withSwitch(async page => {
    await page.locator('.simple-new').click()
    await page.locator('.ant-dropdown-menu-item', { hasText: 'SSH' }).click()
    const form = page.locator('.simple-form')
    await expect(form.locator('.custom-modal-title')).toContainText('Nueva sesión')
    await page.waitForTimeout(300)
    await shot(page, 'new')
    await expect(form.locator('#ssh-form_term')).toBeHidden()
    const save = form.locator('.bf-actions button', { hasText: /^guardar$/i })
    await save.click()
    await expect(form).toContainText('Escribe la IP o el nombre del equipo')
    expect(await page.evaluate(() => window.store.bookmarks.some(b => b.type === 'ssh' && !b.host))).toBe(false)
    await form.locator('#ssh-form_title').fill('nuevo')
    await form.locator('#ssh-form_host').fill('10.0.0.9')
    await form.locator('#ssh-form_username').fill('ana')
    await form.locator('.bf-more').click()
    await expect(form.getByRole('tab').first()).toBeVisible()
    await shot(page, 'new-more')
    await form.locator('.bf-more').click()
    await save.click()
    await expect(form).toHaveCount(0)
    const saved = await page.evaluate(() => window.store.bookmarks.find(b => b.title === 'nuevo'))
    expect([saved.host, saved.port, saved.username, saved.term, saved.enableSftp]).toEqual(['10.0.0.9', 22, 'ana', 'xterm-256color', true])
    // editing keeps what the form does not show
    await page.evaluate(id => {
      window.store.editItem(id, { configVendor: 'cisco', fontSize: 21 }, 'bookmarks')
      window.store.openBookmarkEdit(window.store.bookmarks.find(b => b.id === id))
    }, saved.id)
    await expect(form.locator('.custom-modal-title')).toContainText('Editar equipo')
    await form.locator('#ssh-form_title').fill('cambiado')
    await save.click()
    await expect(form).toHaveCount(0)
    const after = await page.evaluate(id => window.store.bookmarks.find(b => b.id === id), saved.id)
    expect([after.title, after.host, after.configVendor, after.fontSize]).toEqual(['cambiado', '10.0.0.9', 'cisco', 21])
    // save and connect closes the window and opens the session
    const port = await page.evaluate(() => window.store.bookmarksMap.get('sw').port)
    const before = await page.evaluate(() => window.store.tabs.length)
    await page.locator('.simple-new').click()
    await page.locator('.ant-dropdown-menu-item', { hasText: 'SSH' }).click()
    await form.locator('#ssh-form_title').fill('conectado')
    await form.locator('#ssh-form_host').fill('127.0.0.1')
    await form.locator('#ssh-form_port').fill(String(port))
    await form.locator('#ssh-form_username').fill('admin')
    await form.locator('.bf-actions .ant-btn-primary').click()
    await expect(form).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => window.store.tabs.length)).toBe(before + 1)
    await expect.poll(() => page.evaluate(() => window.store.currentTab?.status)).toBe('success')
    for (const type of ['RDP', 'VNC', 'Telnet', 'FTP', 'Web', 'serial']) {
      await page.locator('.simple-new').click()
      await page.locator('.ant-dropdown-menu-item', { hasText: new RegExp(type, 'i') }).first().click()
      await expect(form.locator('.bf-actions')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(form).toHaveCount(0)
    }
    // Classic keeps its own page
    await page.evaluate(() => { window.store.setUiMode('classic'); window.store.openBookmarkEdit(window.store.bookmarks.find(b => b.id === 'sw')) })
    await expect(page.locator('.setting-wrap .bf-title')).toBeVisible()
    await expect(page.locator('.bf-more')).toHaveCount(0)
  })
})
