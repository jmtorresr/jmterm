/**
 * the folder devices of the network can reach over TFTP or FTP, see
 * src/app/lib/share-files.js
 */

export default Store => {
  Store.prototype.openShareFiles = function () {
    window.store.shareFilesOpen = true
  }

  Store.prototype.handleCloseShareFiles = function () {
    window.store.shareFilesOpen = false
  }

  Store.prototype.callShare = async function (name, ...args) {
    const res = await window.pre.runGlobalAsync(name, ...args)
    if (!res?.error) window.store.fileShare = res?.running ? res : null
    return res
  }
}
