/**
 * Package one installer: node src/build/bin/build-release.js <source>
 * Run after `npm run b`. The source becomes the file name suffix, and it is what
 * the app asks for when it updates itself.
 */
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
const { resolve } = require('node:path')
const { writeSrc, patchNsisKeepShortcuts } = require('./build-common')
const { version } = require('../../../package.json')

const targets = {
  'win-x64-installer.exe': ['--win', 'nsis', '--x64'],
  'mac-x64.dmg': ['--mac', 'dmg', '--x64'],
  'mac-arm64.dmg': ['--mac', 'dmg', '--arm64'],
  'linux-amd64.deb': ['--linux', 'deb', '--x64'],
  'linux-x86_64.rpm': ['--linux', 'rpm', '--x64'],
  'linux-x86_64.AppImage': ['--linux', 'AppImage', '--x64']
}

const src = process.argv[2]
if (!targets[src]) throw new Error('Unknown target: ' + src)
if (src.startsWith('win')) patchNsisKeepShortcuts()
writeSrc(src)
execFileSync(process.execPath, [
  resolve('node_modules/electron-builder/cli.js'), ...targets[src],
  '--config', 'src/build/electron-builder.json', '--publish', 'never'
], { stdio: 'inherit' })

const file = `dist/jmterm-${version}-${src}`
if (!fs.existsSync(file)) throw new Error('Missing ' + file)
