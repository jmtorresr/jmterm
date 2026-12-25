/**
 * the network tools window, see src/app/lib/net-tools.js
 */

export default Store => {
  Store.prototype.openNetTools = function (host = '') {
    const { store } = window
    store.netToolsHost = host || store.currentTab?.host || ''
    store.netToolsOpen = true
  }

  Store.prototype.handleCloseNetTools = function () {
    window.store.netToolsOpen = false
  }
}
