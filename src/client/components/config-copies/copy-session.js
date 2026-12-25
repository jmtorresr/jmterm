/**
 * Takes a copy from a session: one that is open, or one opened in the
 * background only for this
 */

import { refs } from '../common/ref'
import newTerm from '../../common/new-terminal'
import { statusMap } from '../../common/constants'
import { commandLines, isPager } from '../../common/config-copies.js'
import { loadTerminal } from '../terminal/xterm-loader.js'
import { askedOf, forgetAsked } from '../terminal/unattended-prompts.js'
import { captureConfig, lineAtCursor } from './capture.js'

const connectTimeout = 60000
const promptTimeout = 25000
// a banner can pause before the prompt
const promptQuiet = 1500
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const fail = (code, text) => Object.assign(new Error(code), { code, text })

/** @throws Error with a `code` of `copiesError_*` */
export async function readConfig ({ tabId, vendor, signal, onLines }) {
  const session = refs.get('term-' + tabId)
  if (!session?.attachAddon) throw fail('closed')
  // the commands are for this device alone
  window.store.stopSimpleBroadcast()
  const { text, error } = await captureConfig({
    term: session.term,
    listen: session.attachAddon.addDataTap,
    send: data => session.attachAddon._sendData(data),
    commands: commandLines(vendor.commands),
    Terminal: await loadTerminal(),
    signal,
    onLines
  })
  if (error) throw fail(error, text)
  return text
}

function openInBackground (item, run) {
  const { store } = window
  const tab = {
    ...JSON.parse(JSON.stringify(item)),
    from: 'bookmarks',
    srcId: item.id,
    ...newTerm(true, true),
    batch: store.currentLayoutBatch,
    // only the terminal: no files, tunnels or desktop with it
    enableSftp: false,
    sshTunnels: [],
    x11: false,
    tabCount: store.nextTabCount(),
    status: statusMap.processing,
    pane: 'terminal',
    unattended: run
  }
  store.tabs.push(tab)
  return tab.id
}

async function untilConnected (id, signal) {
  const end = Date.now() + connectTimeout
  while (Date.now() < end) {
    await wait(150)
    if (signal.aborted) throw fail('cancelled')
    const tab = window.store.tabs.find(t => t.id === id)
    const asked = askedOf(id)
    if (asked) throw fail(asked)
    if (!tab) throw fail('closed')
    if (tab.status === statusMap.success && refs.get('term-' + id)?.attachAddon) return
    if (tab.status === statusMap.error) {
      const text = refs.get('term-' + id)?.state.terminalError?.message || ''
      // the question can arrive right after the error
      await wait(200)
      throw fail(askedOf(id) || (/authentication|password|permission denied/i.test(text) ? 'password' : 'connect'), text)
    }
  }
  throw fail('connect')
}

async function untilPrompt (id, signal) {
  const end = Date.now() + promptTimeout
  let last = ''
  let since = Date.now()
  let answered = ''
  while (Date.now() < end) {
    await wait(150)
    if (signal.aborted) throw fail('cancelled')
    const session = refs.get('term-' + id)
    if (!session?.term) throw fail('closed')
    const { active } = session.term.buffer
    const line = lineAtCursor(active)
    const now = `${active.baseY + active.cursorY} ${line}`
    if (now !== last) {
      last = now
      since = Date.now()
    } else if (Date.now() - since > promptQuiet) {
      if (/[\p{L}\p{N}~)\]}].*[>#$%\]]\s*$/u.test(line)) return
      // "press any key to continue" of some brands
      if (isPager(line) && answered !== now) {
        answered = now
        session.attachAddon._sendData(' ')
      }
    }
  }
  throw fail('noprompt')
}

/** The configuration of a saved server, connecting to it if it is not open. */
export async function readServer ({ id, vendor, signal, onStep }) {
  const { store } = window
  const open = store.tabs.find(t => t.srcId === id && t.status === statusMap.success)
  const onLines = n => onStep({ state: 'reading', n })
  onStep({ state: 'connecting' })
  if (open) return readConfig({ tabId: open.id, vendor, signal, onLines })
  const run = newTerm(true, true).id
  const tabId = openInBackground(store.bookmarksMap.get(id), run)
  try {
    await untilConnected(tabId, signal)
    await untilPrompt(tabId, signal)
    return await readConfig({ tabId, vendor, signal, onLines })
  } finally {
    // also the one an automatic reconnection would have left
    store.removeTabs(tab => tab.unattended === run)
    forgetAsked(tabId)
  }
}
