/**
 * dated configuration copies of network devices, kept encrypted in the
 * database of this computer: one record per server, newest copy first
 */

import { find, findOne, remove, update } from '../common/db'
import uid from '../common/uid'
import { copiesKey, sameConfig } from '../common/config-copies.js'
import createName from '../common/create-title'

const table = 'configCopies'

export default Store => {
  Store.prototype.openConfigCopies = function (item, tabId = '') {
    const { store } = window
    const key = tabId ? copiesKey(item, store.bookmarksMap) : item.id
    store.configCopiesOf = { key, tabId, title: createName(item) }
  }

  Store.prototype.handleCloseConfigCopies = function () {
    window.store.configCopiesOf = null
  }

  // of a folder, of some servers, or of a folder picked there
  Store.prototype.openCopyMany = function ({ groupId = '', ids = [] } = {}) {
    window.store.copyManyOf = { groupId, ids }
  }

  Store.prototype.handleCloseCopyMany = function () {
    window.store.copyManyOf = null
  }

  Store.prototype.listConfigCopies = async function (key) {
    return (await findOne(table, key))?.value || []
  }

  // An unchanged configuration only moves the date the last copy was checked.
  Store.prototype.addConfigCopy = async function (key, { text, vendor }) {
    const copies = await window.store.listConfigCopies(key)
    const now = Date.now()
    const [last] = copies
    const unchanged = !!last && sameConfig(last.text, text)
    if (unchanged) last.checked = now
    else copies.unshift({ id: uid(), date: now, vendor, text })
    await update(key, copies, table)
    return { copies: await window.store.listConfigCopies(key), unchanged }
  }

  Store.prototype.delConfigCopy = async function (key, id) {
    const copies = (await window.store.listConfigCopies(key)).filter(c => c.id !== id)
    if (copies.length) await update(key, copies, table)
    else await remove(table, key)
    return copies
  }

  Store.prototype.exportConfigCopies = async function () {
    return (await find(table)).map(({ id, value }) => ({ id, value }))
  }

  // Joins the copies of a backup with the ones here; none is lost.
  Store.prototype.importConfigCopies = async function (records) {
    if (!Array.isArray(records)) return
    for (const { id, value } of records) {
      if (!id || !Array.isArray(value)) continue
      const all = new Map([...value, ...await window.store.listConfigCopies(id)].map(c => [c.id, c]))
      await update(id, [...all.values()].sort((a, b) => b.date - a.date), table)
    }
  }

  Store.prototype.setDeviceVendor = function (key, vendor) {
    const { store } = window
    if (store.bookmarksMap.has(key)) store.editItem(key, { configVendor: vendor }, 'bookmarks')
  }

  Store.prototype.saveConfigVendor = function ({ id = 'own-' + uid(), name, commands }) {
    const { store } = window
    const own = (store.config.configVendors || []).filter(v => v.id !== id)
    store.setConfig({
      configVendors: [...own, { id, name, commands }].sort((a, b) => a.name.localeCompare(b.name))
    })
    return id
  }

  Store.prototype.delConfigVendor = function (id) {
    const { store } = window
    store.setConfig({ configVendors: (store.config.configVendors || []).filter(v => v.id !== id) })
  }
}
