/**
 * Must load before anything reads a path or safeStorage.
 *
 * On Windows safeStorage decrypts with a key kept in <userData>/Local State, and
 * userData follows the app name. Saved passwords were encrypted while the app was
 * named electerm, so losing that folder would make them unreadable.
 */
const { app } = require('electron')
const { join } = require('path')

if (process.platform === 'win32' && !app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', join(app.getPath('appData'), 'electerm'))
}
