/**
 * Asks an open session for the configuration of its device.
 *
 * The answer is drawn in a terminal nobody sees, the size of the real one:
 * pagers erase themselves with backspaces and cursor moves, and that is the
 * one thing that understands all of them.
 */

import { isPager, isPrompt, readAnswer, samePrompt } from '../../common/config-copies.js'

const pollEvery = 100
// a page can take a moment: act only on a screen that stopped moving
const quietFor = 350
// "Building configuration..." can take long on an old switch
const giveUpAfter = 45000

export function lineAtCursor (buffer) {
  let y = buffer.baseY + buffer.cursorY
  let text = buffer.getLine(y)?.translateToString(true) || ''
  while (buffer.getLine(y)?.isWrapped) text = buffer.getLine(--y).translateToString(false) + text
  return text
}

function allLines (buffer) {
  const lines = []
  for (let i = 0; i <= buffer.baseY + buffer.cursorY; i++) {
    const line = buffer.getLine(i)
    const wrapped = buffer.getLine(i + 1)?.isWrapped
    const text = line.translateToString(!wrapped)
    if (line.isWrapped && lines.length) lines[lines.length - 1] += text
    else lines.push(text)
  }
  return lines
}

/**
 * @param {object} p
 * @param {object} p.term - the xterm of the session, only read
 * @param {(fn: Function) => Function} p.listen - subscribe to what the device sends
 * @param {(text: string) => void} p.send
 * @param {string[]} p.commands - the answer of the last one is the configuration
 * @param {Function} p.Terminal - xterm's class
 * @param {AbortSignal} p.signal
 * @param {(count: number) => void} [p.onLines]
 * @returns {Promise<{text: string, error: string}>} error: '', 'refused' or 'empty'
 * @throws Error with code 'busy', 'timeout' or 'cancelled'
 */
export async function captureConfig ({ term, listen, send, commands, Terminal, signal, onLines, timeout = giveUpAfter }) {
  const fail = code => Object.assign(new Error(code), { code })
  const { active } = term.buffer
  const prompt = lineAtCursor(active)
  // half a command or a full screen program: do not type over it
  if (active.type === 'alternate' || !isPrompt(prompt)) throw fail('busy')

  async function run (command) {
    const screen = new Terminal({
      cols: term.cols, rows: term.rows, scrollback: 500000, allowProposedApi: true
    })
    let last = Date.now()
    let pending = 0
    const stop = listen(text => {
      last = Date.now()
      pending++
      screen.write(text, () => { pending-- })
    })
    try {
      send(command + '\r')
      while (true) {
        await new Promise(resolve => setTimeout(resolve, pollEvery))
        if (signal?.aborted) throw fail('cancelled')
        const quiet = Date.now() - last
        if (pending || quiet < quietFor) continue
        const buffer = screen.buffer.active
        const line = lineAtCursor(buffer)
        const row = buffer.baseY + buffer.cursorY
        onLines?.(row)
        if (row > 0 && samePrompt(line, prompt)) {
          return readAnswer(allLines(buffer), command, prompt)
        }
        if (isPager(line)) {
          last = Date.now()
          send(' ')
        } else if (quiet > timeout) {
          throw fail('timeout')
        }
      }
    } finally {
      stop()
      screen.dispose()
    }
  }

  let answer
  for (const command of commands) answer = await run(command)
  return answer
}
