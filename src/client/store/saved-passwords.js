/**
 * the passwords window: names shared by many servers
 */

import uid from '../common/uid'
import { settingMap } from '../common/constants'
import { attach, credentialFields, detach, usesCredential } from '../common/saved-passwords.js'

export default Store => {
  Store.prototype.openPasswords = function () {
    window.store.passwordsOpen = true
  }

  Store.prototype.handleClosePasswords = function () {
    window.store.passwordsOpen = false
  }

  // `servers` are all the ones that have to use it, also the ones that do now
  Store.prototype.saveCredential = function ({ id, servers, ...values }) {
    const { store } = window
    const old = store.profiles.find(p => p.id === id)
    if (old) {
      for (const item of store.bookmarks) {
        if (usesCredential(item, id) && !servers.includes(item.id)) {
          store.editItem(item.id, detach(item, old), settingMap.bookmarks)
        }
      }
      store.editItem(id, credentialFields(values, old), settingMap.profiles)
    } else {
      id = 'pass-' + uid()
      store.addItem({ id, ...credentialFields(values) }, settingMap.profiles)
    }
    for (const item of store.bookmarks) {
      if (servers.includes(item.id) && !usesCredential(item, id)) {
        store.editItem(item.id, attach(id), settingMap.bookmarks)
      }
    }
    return id
  }

  Store.prototype.delCredential = function (id) {
    const { store } = window
    const old = store.profiles.find(p => p.id === id)
    if (!old) return
    for (const item of store.bookmarks) {
      if (usesCredential(item, id)) store.editItem(item.id, detach(item, old), settingMap.bookmarks)
    }
    store.delItem(old, settingMap.profiles)
  }
}
