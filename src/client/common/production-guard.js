/**
 * Which servers are production, and when a command needs a confirmation.
 *
 * A bookmark group is marked with `production: true` and its subgroups inherit
 * the mark. Nothing here has an effect until the user marks a group.
 *
 * Kept free of client constants so unit-ci can load it directly.
 */

import buildMap from './build-map.js'

// the tabs that have no terminal to send a command to
const nonTerminalTypes = new Set(['web', 'rdp', 'vnc', 'spice', 'ftp'])
const defaultPorts = { ssh: 22, telnet: 23 }

// source tab id -> production tab ids the user agreed to type into
const confirmedBroadcasts = new Map()

export function getProductionBookmarkIds (bookmarkGroups = []) {
  const ids = new Set()
  const pending = bookmarkGroups.filter(group => group.production)
  if (!pending.length) {
    return ids
  }
  const byId = buildMap(bookmarkGroups)
  const seen = new Set()
  while (pending.length) {
    const group = pending.pop()
    if (!group || seen.has(group.id)) {
      continue
    }
    seen.add(group.id)
    for (const id of group.bookmarkIds || []) {
      ids.add(id)
    }
    for (const id of group.bookmarkGroupIds || []) {
      pending.push(byId.get(id))
    }
  }
  return ids
}

function endpoint ({ type, host, port }) {
  const t = type || 'ssh'
  return `${t}|${String(host).trim().toLowerCase()}|${Number(port) || defaultPorts[t] || ''}`
}

/**
 * A tab opened from a bookmark follows the folder of that bookmark. History and
 * quick connect tabs keep no link to one, so they are matched by address.
 */
export function isProductionTab (tab, { bookmarkGroups, bookmarks = [] }) {
  if (!tab) {
    return false
  }
  const ids = getProductionBookmarkIds(bookmarkGroups)
  if (!ids.size) {
    return false
  }
  if (tab.from === 'bookmarks' && bookmarks.some(b => b.id === tab.srcId)) {
    return ids.has(tab.srcId)
  }
  if (!tab.host) {
    return false
  }
  const target = endpoint(tab)
  return bookmarks.some(b => ids.has(b.id) && b.host && endpoint(b) === target)
}

/**
 * The terminals a command would reach. A single one never needs confirming.
 */
export function getRunTargets (tabIds, store) {
  const wanted = new Set(tabIds)
  const targets = store.tabs
    .filter(tab => wanted.has(tab.id) && !nonTerminalTypes.has(tab.type))
    .map(tab => ({ tab, production: isProductionTab(tab, store) }))
  return {
    targets,
    needsConfirm: targets.length > 1 && targets.some(t => t.production)
  }
}

export function setConfirmedBroadcast (sourceId, targets) {
  if (!targets) {
    confirmedBroadcasts.delete(sourceId)
    return
  }
  confirmedBroadcasts.set(sourceId, new Set(
    targets.filter(t => t.production).map(t => t.tab.id)
  ))
}

/**
 * A production terminal that was not in the confirmation, because it was opened
 * or marked later, receives nothing.
 */
export function canBroadcastTo (sourceId, tab, store) {
  return !isProductionTab(tab, store) ||
    Boolean(confirmedBroadcasts.get(sourceId)?.has(tab.id))
}
