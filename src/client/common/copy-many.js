/**
 * Copies of the configuration of many devices in one go: which devices a
 * folder has, how many are read at a time and when it is safer to stop.
 */

import { canCopyConfig, diffLines, sameConfig } from './config-copies.js'

// old switches and slow links: few at a time
export const atOnce = 3
// a wrong password tried on every device can lock the account
export const maxRejected = 3

/** Every device of a folder and the folders inside it, in list order. */
export function devicesOf (groupId, groups, bookmarksMap) {
  const byId = new Map(groups.map(g => [g.id, g]))
  const seen = new Set()
  const found = new Set()
  function walk (id) {
    const group = byId.get(id)
    if (!group || seen.has(id)) return
    seen.add(id)
    for (const child of group.bookmarkIds || []) {
      if (canCopyConfig(bookmarksMap.get(child)) && bookmarksMap.get(child).type !== 'serial') found.add(child)
    }
    for (const child of group.bookmarkGroupIds || []) walk(child)
  }
  walk(groupId)
  return [...found]
}

/** What a new copy says next to the one before it. */
export function copyResult ({ copies, unchanged }) {
  if (unchanged) return { state: 'same' }
  if (copies.length < 2) return { state: 'first' }
  const [now, before] = copies
  if (sameConfig(before.text, now.text)) return { state: 'same' }
  return { state: 'changed', n: diffLines(before.text, now.text).filter(r => r.type !== ' ').length }
}

/**
 * Runs `take` for every id, a few at a time. A device that fails does not stop
 * the others, unless several in a row reject the password.
 *
 * @param {(id: string) => Promise<object>} take - resolves with the result, throws with `code`
 * @param {(id: string, result: object) => void} onResult
 * @returns {Promise<''|'cancelled'|'rejected'>} why it stopped before the end
 */
export async function copyAll ({ ids, take, onResult, signal, workers = atOnce }) {
  const left = [...ids]
  let rejected = 0
  async function work () {
    while (left.length && !signal.aborted && rejected < maxRejected) {
      const id = left.shift()
      try {
        onResult(id, await take(id))
        rejected = 0
      } catch (err) {
        if (err.code === 'cancelled') return onResult(id, { state: '' })
        if (err.code === 'password') rejected++
        onResult(id, { state: 'failed', code: err.code || 'other', text: err.text || (err.code ? '' : err.message) })
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(workers, ids.length) }, work))
  if (signal.aborted) return 'cancelled'
  return left.length ? 'rejected' : ''
}
