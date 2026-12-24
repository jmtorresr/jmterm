/**
 * Bookmark search behind the quick open dialog.
 *
 * Kept free of client constants so unit-ci can load it directly.
 */

import buildMap from './build-map.js'
import { groupTitle } from './group-title.js'
import { mapBookmarkGroupTree } from './bookmark-group-tree.js'
import { parseSearchKeywords, matchesSearchKeywords } from './search-keywords.js'
import { getProductionBookmarkIds } from './production-guard.js'

// "produccion" has to find "Producción"
function fold (text) {
  return String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

// ancestor group titles by bookmark id, outermost first
function getPaths (bookmarkGroups) {
  const paths = new Map()
  mapBookmarkGroupTree(bookmarkGroups, {
    mapGroup: (group, children) => {
      const own = (group.bookmarkIds || []).filter(id => !paths.has(id))
      own.forEach(id => paths.set(id, []))
      const ids = [...own, ...children.flat()]
      ids.forEach(id => paths.get(id).unshift(groupTitle(group)))
      return ids
    }
  })
  return paths
}

function rank (bookmark, term) {
  if (!term) return 0
  const title = fold(bookmark.title)
  if (title.startsWith(term)) return 0
  if (title.includes(term)) return 1
  return fold(bookmark.host).includes(term) ? 2 : 3
}

/**
 * @returns {Array<{bookmark: object, path: string[], production: boolean}>}
 */
export function searchQuickOpen ({ bookmarks = [], bookmarkGroups = [], query = '', limit = 50 }) {
  const keywords = parseSearchKeywords(fold(query))
  const paths = getPaths(bookmarkGroups)
  const productionIds = getProductionBookmarkIds(bookmarkGroups)
  return [...buildMap(bookmarks).values()]
    .filter(b => matchesSearchKeywords(
      fold([b.title, b.host, b.username, b.url, b.path, b.description, ...(paths.get(b.id) || [])].join(' ')),
      keywords
    ))
    .map(bookmark => ({ bookmark, order: rank(bookmark, keywords.include[0]) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, limit)
    .map(({ bookmark }) => ({
      bookmark,
      path: paths.get(bookmark.id) || [],
      production: productionIds.has(bookmark.id)
    }))
}
