/**
 * Lists of the start page of the Simple interface.
 *
 * Kept free of client constants so unit-ci can load it directly.
 */

const plain = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Every word has to be somewhere; names that start with the search go first. */
export function findServers (bookmarks, query, limit = 12) {
  const words = plain(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const found = []
  for (const b of bookmarks) {
    const title = plain(b.title)
    const all = [title, plain(b.host), plain(b.url), plain(b.description)].join(' ')
    if (words.every(w => all.includes(w))) {
      found.push([title.startsWith(words[0]) || plain(b.host) === words[0] ? 0 : 1, b])
    }
  }
  return found.sort((a, b) => a[0] - b[0]).slice(0, limit).map(f => f[1])
}

const endpoint = d => [d.type || 'ssh', d.host, d.port, d.username, d.url, d.path].map(v => v ?? '').join('|')

/**
 * The last servers used, each once. What is only on this computer is left out.
 * The history keeps no link to the saved server, so it is found by address.
 */
export function recentServers (history, bookmarks, limit = 8) {
  const saved = new Map()
  for (const b of bookmarks) {
    const key = endpoint(b)
    saved.set(key, [...saved.get(key) || [], b])
  }
  const seen = new Set()
  const res = []
  for (const { tab, time } of history || []) {
    if (!tab || (!tab.host && !tab.url && !tab.path)) continue
    const address = endpoint(tab)
    const same = saved.get(address)
    const bookmark = same?.find(b => b.title === tab.title) || same?.[0]
    const key = bookmark?.id || address
    if (seen.has(key)) continue
    seen.add(key)
    res.push({ bookmark, tab: { ...tab, id: tab.id || key }, time })
    if (res.length === limit) break
  }
  return res
}

const units = [['day', 86400], ['hour', 3600], ['minute', 60]]

export function timeAgo (time, language = 'en', now = Date.now()) {
  if (!time) return ''
  let format
  try {
    format = new Intl.RelativeTimeFormat(String(language).replace('_', '-'), { numeric: 'auto' })
  } catch {
    format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  }
  const seconds = Math.max(0, (now - time) / 1000)
  if (seconds < 60) return format.format(0, 'second')
  const [unit, size] = units.find(([, size]) => seconds >= size)
  return format.format(-Math.floor(seconds / size), unit)
}
