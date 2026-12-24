/**
 * Which saved servers have a session open, and which ones were open the last
 * time the app was used.
 */

const order = ['error', 'processing', 'success']

// server id: state of its best session
export function openStates (tabs) {
  const states = {}
  for (const { srcId, status } of tabs) {
    if (!srcId) continue
    const state = order.includes(status) ? status : 'processing'
    if (order.indexOf(state) > order.indexOf(states[srcId])) states[srcId] = state
  }
  return states
}

// what can still be recovered: saved servers that are not open already
export function sessionsToRecover (previous, tabs, bookmarksMap) {
  if (!Array.isArray(previous)) return []
  const open = new Set(tabs.map(t => t.srcId))
  return [...new Set(previous)].filter(id => !open.has(id) && bookmarksMap.get(id))
}
