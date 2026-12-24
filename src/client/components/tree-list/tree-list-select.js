/**
 * Choosing several bookmarks of the tree, as the file explorer does it:
 * ctrl (cmd) adds or removes one, shift takes everything from the last click.
 */

/**
 * @param {object} p
 * @param {string[]} p.keys - keys of the visible rows, in order
 * @param {string[]} p.selected - ids chosen so far
 * @param {string} p.anchor - key of the row shift counts from
 * @param {string} p.key - key of the clicked row
 * @param {boolean} p.toggle - ctrl or cmd is down
 * @param {boolean} p.range - shift is down
 * @param {(key: string) => string} p.toId - bookmark id of a row, '' for folders
 * @returns {string[]} the ids chosen now
 */
export function nextSelection ({ keys, selected, anchor, key, toggle, range, toId }) {
  if (range) {
    const to = keys.indexOf(key)
    const from = keys.includes(anchor) ? keys.indexOf(anchor) : to
    const ids = keys
      .slice(Math.min(from, to), Math.max(from, to) + 1)
      .map(toId)
      .filter(Boolean)
    return [...new Set([...(toggle ? selected : []), ...ids])]
  }
  const id = toId(key)
  if (!id) return selected
  return selected.includes(id)
    ? selected.filter(d => d !== id)
    : [...selected, id]
}

/**
 * Take the bookmarks out of their folders and put them, in order, in `groupId`:
 * right after `afterId` when it is there, first otherwise.
 */
export function moveToGroup (groups, ids, groupId, afterId) {
  const target = groups.find(g => g.id === groupId)
  if (!target || !ids.length) return false
  const moving = new Set(ids)
  for (const group of groups) {
    if (group !== target && group.bookmarkIds?.some(id => moving.has(id))) {
      group.bookmarkIds = group.bookmarkIds.filter(id => !moving.has(id))
    }
  }
  const rest = (target.bookmarkIds || []).filter(id => !moving.has(id))
  rest.splice(rest.indexOf(afterId) + 1, 0, ...ids)
  target.bookmarkIds = rest
  return true
}
