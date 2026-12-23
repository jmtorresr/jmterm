/**
 * Run inside the installed app (ELECTRON_RUN_AS_NODE=1) with its app.asar path.
 * The native addons are not rebuilt for Electron, so load both and use a shell.
 */
const { join } = require('node:path')
const modules = join(process.argv[2], 'node_modules')
const win = process.platform === 'win32'

require(join(modules, 'serialport')).SerialPort.list().then(ports => {
  console.log('serial ports:', ports.length)
  const shell = require(join(modules, 'node-pty')).spawn(
    win ? 'cmd.exe' : '/bin/sh', win ? ['/c', 'echo pty-%OS%'] : ['-c', 'echo pty-$((40+2))'], { env: process.env }
  )
  let out = ''
  shell.onData(data => { out += data })
  shell.onExit(() => {
    const ok = out.includes(win ? 'pty-Windows_NT' : 'pty-42')
    console.log(ok ? 'terminal works' : 'unexpected output: ' + out)
    process.exit(ok ? 0 : 1)
  })
})
setTimeout(() => {
  console.log('timed out')
  process.exit(1)
}, 20000)
