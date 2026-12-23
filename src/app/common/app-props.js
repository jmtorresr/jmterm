/**
 * app path
 */
const { app } = require('electron')
const { join, dirname, resolve } = require('path')
const constants = require('./runtime-constants')
const installSrc = require('../lib/install-src')

function getDataPath () {
  const defaultValue = {
    // Windows keeps electerm's folder, so sessions made before the rename stay.
    // Elsewhere the OS keyring entry follows the app name: sharing the folder
    // would let each app replace the key that decrypts the other's passwords.
    appPath: constants.isWin ? app.getPath('appData') : join(app.getPath('appData'), 'jmterm'),
    isPortable: false
  }
  if (!constants.isWin) {
    return defaultValue
  }
  const exePath = dirname(app.getPath('exe'))
  const p = exePath + '\\' + 'electerm'
  if (
    installSrc === 'win-x64-portable.tar.gz' ||
    require('fs').existsSync(
      p
    )
  ) {
    return {
      appPath: exePath,
      exePath,
      isPortable: true
    }
  }
  return {
    ...defaultValue,
    exePath
  }
}

module.exports = {
  ...getDataPath(),
  sshKeysPath: resolve(
    app.getPath('home'),
    '.ssh'
  ),
  ...constants
}
