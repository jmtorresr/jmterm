const { test, expect, _electron: electron } = require('@playwright/test')
const { currentTestOptions } = require('./common/launch-options')

// Local terminals stand in for servers: the guard only looks at the folder of
// the bookmark, and what each shell printed shows who received a command.
async function setup (page) {
  await page.waitForFunction(() => window.store?.configLoaded && window.store.activeTabId)
  await page.evaluate(() => {
    const { store } = window
    store.setConfig({ language: 'en_us' })
    store.addItems([
      { id: 'prod-a', title: 'alpha', type: 'local' },
      { id: 'dev-b', title: 'beta', type: 'local' }
    ], 'bookmarks')
    store.addBookmarkGroup({ id: 'sub', title: 'Datos', level: 2, bookmarkIds: ['prod-a'] })
    store.addBookmarkGroup({ id: 'top', title: 'Producción', bookmarkIds: [], bookmarkGroupIds: ['sub'] })
    store.addBookmarkGroup({ id: 'dev', title: 'Dev', bookmarkIds: ['dev-b'] })
  })
}

const ready = (page, id) => page.waitForFunction(
  id => window.refs.get('term-' + id)?.attachAddon?.hasReceivedInitialData, id)
const openTab = async (page, bookmark) => {
  const id = await page.evaluate(b => window.store.onSelectBookmark(b), bookmark)
  await ready(page, id)
  return id
}
const output = (page, id) => page.evaluate(id => {
  const { active } = window.refs.get('term-' + id).term.buffer
  return Array.from({ length: active.length }, (_, i) => active.getLine(i).translateToString(true)).join('\n')
}, id)
const dialog = page => page.locator('dialog.production-confirm')
const mark = page => page.evaluate(() => window.store.toggleProductionGroup('top'))

async function withApp (fn) {
  const options = currentTestOptions()
  const app = await electron.launch(options)
  try {
    const page = await app.firstWindow()
    await setup(page)
    await fn(page, app)
  } finally {
    await app.close()
  }
}

test('quick open finds a server from a focused terminal and opens it', async () => {
  await withApp(async page => {
    const first = await page.evaluate(() => window.store.activeTabId)
    await ready(page, first)
    await page.evaluate(id => window.refs.get('term-' + id).term.focus(), first)
    await page.keyboard.press('Control+Shift+K')
    const input = page.locator('.quick-open-input')
    await expect(input).toBeFocused()
    await input.fill('nothing-like-this')
    await expect(page.locator('.quick-open-empty')).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(input).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(input).toHaveCount(0)
    expect(await page.evaluate(() => {
      window.store.setConfig({ language: 'es_es' })
      const text = window.translate('quickOpen')
      window.store.setConfig({ language: 'en_us' })
      return text
    })).toBe('Buscador rápido')

    // typing right after the shortcut must not reach the terminal
    await page.keyboard.press('Control+Shift+K')
    await page.keyboard.type('produccion alp')
    expect(await output(page, first)).not.toContain('prod')
    await expect(page.locator('.quick-open-item')).toHaveCount(1)
    await expect(page.locator('.quick-open-item')).toContainText('Producción / Datos')
    await page.screenshot({ path: test.info().outputPath('quick-open.png') })
    await page.keyboard.press('Enter')
    await expect(input).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => window.store.currentTab?.srcId)).toBe('prod-a')
    // the terminal takes the keyboard back
    const id = await page.evaluate(() => window.store.activeTabId)
    await page.waitForFunction(id => document.activeElement === window.refs.get('term-' + id)?.term?.textarea, id)
  })
})

test('a folder is marked from its menu, colours its tabs and survives a restart', async () => {
  const options = currentTestOptions()
  let app = await electron.launch(options)
  try {
    let page = await app.firstWindow()
    await setup(page)
    const a = await openTab(page, 'prod-a')
    const b = await openTab(page, 'dev-b')
    const tab = id => page.locator(`.tabs .tab[data-id="${id}"]`)
    await expect(tab(a)).not.toHaveClass(/is-production/)
    await page.evaluate(() => { window.store.expandedKeys = ['top', 'sub', 'dev'] })
    await page.evaluate(() => {
      // an unpinned panel hides once the pointer leaves it for the menu
      window.store.pinned = true
      window.store.sidebarPanelTab = 'bookmarks'
      window.store.setOpenedSideBar('bookmarks')
    })
    const row = page.locator('.tree-list-row', { has: page.locator('[data-item-id="top"]') })
    await row.hover()
    await row.locator('button[aria-haspopup="menu"]').click()
    await page.getByText('Mark as production', { exact: true }).click()
    await expect(tab(a)).toHaveClass(/is-production/)
    await expect(tab(b)).not.toHaveClass(/is-production/)
    await expect(page.locator('.tree-list-row.is-production')).toHaveCount(3)
    await page.screenshot({ path: test.info().outputPath('marked.png') })
    await page.waitForTimeout(1500)
    await app.close()

    app = await electron.launch(options)
    page = await app.firstWindow()
    await page.waitForFunction(() => window.store?.configLoaded && window.store.activeTabId)
    expect(await page.evaluate(() => window.store.bookmarkGroups.find(g => g.id === 'top').production)).toBe(true)
  } finally {
    await app.close()
  }
})

test('a batch command that reaches production waits for a confirmation', async () => {
  await withApp(async page => {
    await mark(page)
    const a = await openTab(page, 'prod-a')
    const b = await openTab(page, 'dev-b')
    const send = async cmd => {
      await page.evaluate(ids => { window.store._batchInputSelectedTabIds = new Set(ids) }, [a, b])
      const area = page.locator('.batch-input-outer textarea').first()
      if (!await area.isVisible()) await page.locator('.batch-input-holder').click()
      await area.fill(cmd)
      await area.press('Enter')
    }
    await send('echo guard-one')
    await expect(dialog(page)).toContainText('alpha')
    await expect(dialog(page)).toContainText('beta')
    await expect(dialog(page).locator('.production-tag')).toHaveCount(1)
    await expect(dialog(page).locator('.custom-modal-cancel-btn')).toBeFocused()
    await page.screenshot({ path: test.info().outputPath('confirm.png') })
    // a repeated enter cancels, and the command is still there to edit
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toHaveCount(0)
    await expect(page.locator('.batch-input-outer textarea').first()).toHaveValue('echo guard-one')
    expect(await output(page, a)).not.toContain('guard-one')
    expect(await output(page, b)).not.toContain('guard-one')

    await send('echo guard-two')
    await dialog(page).locator('.production-confirm-run').click()
    await expect.poll(() => output(page, a)).toContain('guard-two')
    await expect.poll(() => output(page, b)).toContain('guard-two')

    // without the mark nothing asks
    await mark(page)
    await send('echo guard-three')
    await expect.poll(() => output(page, a)).toContain('guard-three')
    await expect(dialog(page)).toHaveCount(0)
  })
})

test('a quick command in several terminals waits for a confirmation', async () => {
  await withApp(async page => {
    await mark(page)
    const a = await openTab(page, 'prod-a')
    const b = await openTab(page, 'dev-b')
    await page.evaluate(ids => {
      const { store } = window
      store.addQuickCommand({ id: 'qc', name: 'My command', commands: [{ command: 'echo guard-quick', delay: 1 }] })
      store.openQmRunInTabs('qc')
      store._batchInputSelectedTabIds = new Set(ids)
    }, [a, b])
    const run = page.locator('.ant-modal-footer .ant-btn-primary')
    await run.click()
    await expect(dialog(page)).toContainText('My command')
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    expect(await output(page, a)).not.toContain('guard-quick')
    await run.click()
    await dialog(page).locator('.production-confirm-run').click()
    await expect.poll(() => output(page, a)).toContain('guard-quick')
    await expect.poll(() => output(page, b)).toContain('guard-quick')
  })
})

test('broadcast typing asks first and skips production opened later', async () => {
  await withApp(async page => {
    await mark(page)
    const a = await openTab(page, 'prod-a')
    const b = await openTab(page, 'dev-b')
    const icon = page.locator('.session-current .broadcast-icon')
    await icon.click()
    await expect(dialog(page)).toContainText('alpha')
    await page.keyboard.press('Escape')
    await expect(icon).not.toHaveClass(/active/)
    await icon.click()
    await dialog(page).locator('.production-confirm-run').click()
    await expect(icon).toHaveClass(/active/)

    const late = await openTab(page, 'prod-a')
    await page.evaluate(id => window.store.clickTab(id, 0), b)
    await page.evaluate(id => window.refs.get('term-' + id).term.focus(), b)
    await page.keyboard.type('echo guard-cast')
    await page.keyboard.press('Enter')
    await expect.poll(() => output(page, b)).toContain('guard-cast')
    await expect.poll(() => output(page, a)).toContain('guard-cast')
    expect(await output(page, late)).not.toContain('guard-cast')
  })
})

test('lists and tabs show the name and the address apart', async () => {
  await withApp(async page => {
    await page.evaluate(() => {
      const { store } = window
      store.addItems([
        { id: 'web-c', title: 'panel', type: 'web', url: 'https://10.9.8.7:8443/login?x=1' },
        { id: 'ssh-d', title: 'router', type: 'ssh', host: '10.9.8.6', port: 22, username: 'root' }
      ], 'bookmarks')
      store.addBookmarkGroup({ id: 'net', title: 'Net', bookmarkIds: ['web-c', 'ssh-d'] })
      store.expandedKeys = ['net', 'top']
      store.toggleProductionGroup('top')
    })
    // the label is part of the button, and the click must not close the panel again
    await page.locator('.bookmark-sidebar-toggle .control-icon-label').click()
    await page.evaluate(() => { window.store.pinned = true })
    const row = id => page.locator('.tree-list-row', { has: page.locator(`.tree-item[data-item-id="${id}"]`) })
    await expect(row('web-c').locator('.session-label-name')).toHaveText('panel')
    await expect(row('web-c').locator('.session-label-address')).toHaveText('10.9.8.7:8443')
    await expect(row('web-c').locator('.anticon-global')).toBeVisible()
    await expect(row('ssh-d').locator('.session-label-address')).toHaveText('10.9.8.6')
    await expect(row('net').locator('.tree-item-meta')).toHaveText('2')
    await expect(row('top').locator('.tree-item-meta')).toHaveText('Production')
    // the address is still searchable
    await page.locator('.sidebar-panel-bookmarks input').first().fill('10.9.8.6')
    await expect(row('ssh-d')).toBeVisible()
    await expect(row('web-c')).toHaveCount(0)

    // the title alone in the tab, and the row of the session on screen marked
    await page.locator('.sidebar-panel-bookmarks input').first().fill('')
    const id = await openTab(page, 'dev-b')
    await expect(page.locator(`.tab[data-id="${id}"] .tab-title-text`)).toHaveText('beta')
    await page.evaluate(() => { window.store.expandedKeys = ['dev'] })
    await expect(row('dev-b')).toHaveClass(/is-current/)
    const title = page.locator(`.tab[data-id="${id}"] .tab-title-text`)
    await page.evaluate(id => window.store.updateTab(id, { type: 'ssh', host: '10.9.8.5', port: 22, username: 'root' }), id)
    await expect(title).toHaveText('beta')
    await page.evaluate(() => window.store.setConfig({ showAddressInTab: true }))
    await expect(title).toHaveText('beta - root@10.9.8.5:22')
  })
})
