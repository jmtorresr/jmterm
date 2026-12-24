const { test, expect, _electron: electron } = require('@playwright/test')
const fs = require('fs')
const path = require('path')
const { currentTestOptions } = require('./common/launch-options')
const fakeGithub = require('../common/fake-github')

const password = 'clave-de-copias-1'
let github

test.beforeEach(async () => { github = await fakeGithub() })
test.afterEach(() => github.close())

async function withApp (fn) {
  const options = currentTestOptions()
  options.env = { ...options.env, E2E_GITHUB_API: github.url }
  const app = await electron.launch(options)
  try {
    const page = await app.firstWindow()
    await page.waitForFunction(() => window.store?.configLoaded && window.store.autoSyncReady)
    await page.evaluate(() => window.store.setConfig({ language: 'es_es', cloudBackup: {} }))
    await fn(page, app)
  } finally {
    await app.close()
  }
}

const addServer = page => page.evaluate(() => {
  const { store } = window
  store.addItems([{ id: 'srv-1', title: 'nas', host: '10.0.0.5', username: 'root', password: 'ssh-secreto', type: 'ssh' }], 'bookmarks')
  store.addBookmarkGroup({ id: 'casa', title: 'Casa', bookmarkIds: ['srv-1'] })
})
const connect = (page, extra) => page.evaluate(conf => window.store.connectCloudBackup(conf),
  { repo: 'me/copias', token: 'fake-token', password, ...extra })
const openPanel = async page => {
  await page.evaluate(() => window.store.openSettingSync())
  const panel = page.locator('.cloud-backup')
  await panel.waitFor()
  return panel
}

test('connect, back up, lose a server and restore it from the panel', async () => {
  await withApp(async (page, app) => {
    await addServer(page)
    const panel = await openPanel(page)
    await panel.locator('input').nth(0).fill('me/copias')
    await panel.locator('input').nth(1).fill('fake-token')
    await panel.locator('input').nth(2).fill(password)
    await panel.locator('input').nth(3).fill('distinta')
    await panel.locator('.cloud-backup-connect').click()
    await expect(panel.getByText('Las dos contraseñas son distintas')).toBeVisible()
    expect(github.state.files.size).toBe(0)
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-1.png' })
    await panel.locator('input').nth(3).fill(password)
    await panel.locator('.cloud-backup-connect').click()
    await expect(panel.getByRole('button', { name: 'Restaurar' })).toHaveCount(1)
    expect(github.state.files.size).toBe(1)
    expect([...github.state.files.values()].join()).not.toContain('ssh-secreto')

    await page.evaluate(() => window.store.delItem({ id: 'srv-1' }, 'bookmarks'))
    await page.evaluate(() => window.store.addItems([{ id: 'nuevo', title: 'nuevo', type: 'local' }], 'bookmarks'))
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-2.png' })
    await panel.getByRole('button', { name: 'Restaurar' }).click()
    const modal = page.locator('.cloud-backup-preview')
    await expect(modal).toBeVisible()
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-3.png' })
    // One server comes back, one goes, and what nobody touched is not listed as changed.
    const cells = await modal.locator('tbody tr').evaluateAll(rows => rows.map(r => [...r.cells].map(c => c.textContent)))
    const row = name => cells.find(c => c[0] === name).slice(3)
    expect(row('Marcadores')).toEqual(['1', '1', '0'])
    expect(row('Comandos rápidos')).toEqual(['0', '0', '0'])
    await modal.locator('.ant-btn-dangerous').click()
    await page.waitForFunction(() => window.store.bookmarks.some(b => b.id === 'srv-1'))
    await expect(panel.getByRole('button', { name: 'Restaurar' })).toHaveCount(2)
    const after = await page.evaluate(() => ({
      server: window.store.bookmarks.find(b => b.id === 'srv-1'),
      extra: window.store.bookmarks.some(b => b.id === 'nuevo'),
      group: [...window.store.bookmarkGroups.find(g => g.id === 'casa').bookmarkIds],
      connected: window.store.config.cloudBackup.repo
    }))
    expect(after.server.password).toBe('ssh-secreto')
    expect(after.server.host).toBe('10.0.0.5')
    expect(after.extra).toBe(false)
    expect(after.group).toContain('srv-1')
    expect(after.connected).toBe('me/copias')

    // The state before the restore can be brought back from this computer.
    const undone = await page.evaluate(async () => {
      const { store } = window
      const local = (await store.listCloudBackups()).items.find(i => i.local)
      const res = await store.restoreCloudBackup(await store.previewCloudBackup(local))
      return { res, ids: store.bookmarks.map(b => b.id) }
    })
    expect(undone.res).toBe(true)
    expect(undone.ids).toContain('nuevo')
    expect(undone.ids).not.toContain('srv-1')

    const dir = path.join(await app.evaluate(({ app }) => app.getPath('userData')), 'backups')
    for (const f of fs.readdirSync(dir)) {
      expect(fs.readFileSync(path.join(dir, f), 'utf8')).not.toContain('ssh-secreto')
      fs.rmSync(path.join(dir, f))
    }
  })
})

test('the automatic copy runs once a day, only with changes', async () => {
  await withApp(async page => {
    await addServer(page)
    await connect(page)
    const files = () => github.state.files.size
    const day = 24 * 3600 * 1000
    const auto = plus => page.evaluate(t => window.store.autoCloudBackup(t), Date.now() + plus)
    expect(files()).toBe(1)
    await auto(0)
    expect(files()).toBe(1)
    await auto(day)
    expect(files()).toBe(1)
    await page.evaluate(() => window.store.editItem('srv-1', { title: 'nas2' }, 'bookmarks'))
    await auto(0)
    expect(files()).toBe(1)
    await auto(day)
    expect(files()).toBe(2)
    await page.evaluate(() => window.store.editItem('srv-1', { title: 'nas3' }, 'bookmarks'))
    await page.evaluate(() => window.store.setCloudBackupEnabled(false))
    await auto(day)
    expect(files()).toBe(2)
  })
})

test('a new computer never pushes its empty list, and gets everything back', async () => {
  await withApp(async page => {
    await addServer(page)
    await connect(page)
    await page.evaluate(() => {
      const { store } = window
      store.setConfig({ cloudBackup: {} })
      store.setItems('bookmarks', [])
    })
    await expect(connect(page, { password: 'otra-clave-distinta' })).rejects.toThrow(/no corresponde/)
    expect((await connect(page)).count).toBe(1)
    await page.evaluate(t => window.store.autoCloudBackup(t), Date.now() + 48 * 3600 * 1000)
    expect(github.state.files.size).toBe(1)
    const host = await page.evaluate(async () => {
      const { store } = window
      const [item] = (await store.listCloudBackups()).items
      await store.restoreCloudBackup(await store.previewCloudBackup(item))
      return store.bookmarks.find(b => b.id === 'srv-1').host
    })
    expect(host).toBe('10.0.0.5')
  })
})

test('secrets stay out of exports, assistants and refused connections', async () => {
  await withApp(async page => {
    await addServer(page)
    github.state.readOnly = true
    await expect(connect(page)).rejects.toThrow(/permiso/)
    expect(await page.evaluate(() => window.store.config.cloudBackup.token)).toBeUndefined()
    github.state.readOnly = false
    await connect(page)
    const seen = await page.evaluate(async () => JSON.stringify([
      window.store.mcpGetSettings(), await window.store.collectAllData(), window.store.getSyncConfig()
    ]))
    expect(seen).not.toContain(password)
    expect(seen).not.toContain('fake-token')
  })
})

test('configuration copies travel only when asked, and restoring loses none', async () => {
  await withApp(async page => {
    await addServer(page)
    await connect(page)
    const res = await page.evaluate(async () => {
      const { store } = window
      const own = { name: 'Marca rara', commands: 'ver todo' }
      store.saveConfigVendor(own)
      await store.addConfigCopy('srv-1', { text: 'hostname a', vendor: 'x' })
      // the name of a copy has its second: two in the same one have no order
      const nextSecond = () => new Promise(resolve => setTimeout(resolve, 1100))
      const restoreLast = async () => {
        const { items } = await store.listCloudBackups()
        const saved = await store.previewCloudBackup(items.filter(i => !i.local)[0])
        await store.restoreCloudBackup(saved)
        return saved.data
      }
      const texts = async () => (await store.listConfigCopies('srv-1')).map(c => c.text)
      await nextSecond()
      await store.createCloudBackup()
      const without = 'configCopies' in await restoreLast()
      const kept = await texts()
      store.setCloudBackupConfigCopies(true)
      await nextSecond()
      await store.createCloudBackup()
      const [old] = await store.listConfigCopies('srv-1')
      await store.delConfigCopy('srv-1', old.id)
      await store.addConfigCopy('srv-1', { text: 'hostname b', vendor: 'x' })
      await restoreLast()
      return { without, kept, texts: await texts(), vendors: store.config.configVendors.map(v => v.name) }
    })
    expect(res).toEqual({ without: false, kept: ['hostname a'], texts: ['hostname b', 'hostname a'], vendors: ['Marca rara'] })
    expect([...github.state.files.values()].join()).not.toContain('hostname')
  })
})
