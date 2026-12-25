/**
 * Passwords with a name that many servers share. Each one is a profile whose
 * user and password are the same for every kind of session.
 */

import { usesSshProfile } from './ssh-auth-fields.js'

const kinds = ['ssh', 'telnet', 'rdp', 'vnc', 'ftp']
const keyFields = ['privateKey', 'privateKeyPath', 'certificate', 'certificatePath', 'agentIdentity']
const sshFields = [...keyFields, 'passphrase', 'identityFiles', 'identitiesOnly']

const kindOf = item => item.type || 'ssh'
const isSsh = item => kindOf(item) === 'ssh'
const userField = kind => kind === 'ftp' ? 'user' : 'username'
const hasKey = item => keyFields.some(k => item[k]) || !!item.identityFiles?.length
const usesDirectly = (item, id) => item.profile === id && (!isSsh(item) || usesSshProfile(item))

/** The profile fields to store; what a profile has set apart stays as it is. */
export function credentialFields ({ name, username = '', password = '' }, old = {}) {
  const fields = { name, username, password }
  for (const kind of kinds.slice(1)) {
    const user = userField(kind)
    const own = { ...old[kind] }
    if (!own[user] || own[user] === old.username) own[user] = username
    if (!own.password || own.password === old.password) own.password = password
    fields[kind] = own
  }
  return fields
}

export const usesCredential = (item, id) =>
  usesDirectly(item, id) || !!item.connectionHoppings?.some(hop => usesDirectly(hop, id))

/** A server with its own key keeps it: a saved password would replace it. */
export const canUseCredential = item => kinds.includes(kindOf(item)) && !(isSsh(item) && !usesSshProfile(item) && hasKey(item))

export const attach = id => ({ profile: id, authType: 'profiles', password: '' })

function copyInto (item, profile) {
  const kind = kindOf(item)
  const own = isSsh(item) ? profile : { ...profile, ...profile[kind] }
  const user = userField(kind)
  const fields = { profile: '', authType: 'password', password: own.password || '' }
  if (own[user] || own.username) fields[user] = own[user] || own.username
  if (isSsh(item)) {
    for (const k of sshFields) if (profile[k] !== undefined) fields[k] = profile[k]
    if (hasKey(profile)) fields.authType = 'privateKey'
  }
  return fields
}

/** The changes that leave a server connecting as before without the profile. */
export function detach (item, profile) {
  const fields = usesDirectly(item, profile.id) ? copyInto(item, profile) : {}
  if (item.connectionHoppings?.some(hop => usesDirectly(hop, profile.id))) {
    fields.connectionHoppings = item.connectionHoppings.map(hop =>
      usesDirectly(hop, profile.id) ? { ...hop, ...copyInto(hop, profile) } : hop)
  }
  return fields
}

/** Passwords typed on the servers themselves, the most repeated first. */
export function loosePasswords (bookmarks) {
  const groups = new Map()
  for (const item of bookmarks) {
    if (!item.password || !canUseCredential(item)) continue
    if (isSsh(item) ? usesSshProfile(item) : item.profile) continue
    const username = item[userField(kindOf(item))] || ''
    const key = JSON.stringify([username, item.password])
    if (!groups.has(key)) groups.set(key, { key, username, password: item.password, ids: [] })
    groups.get(key).ids.push(item.id)
  }
  return [...groups.values()].sort((a, b) => b.ids.length - a.ids.length)
}

/** Folders with the servers that can take a saved password, to pick from. */
export function serverTree (groups, bookmarks, title) {
  const items = new Map(bookmarks.filter(canUseCredential).map(b => [b.id, b]))
  const byId = new Map(groups.map(g => [g.id, g]))
  const nested = new Set(groups.flatMap(g => g.bookmarkGroupIds || []))
  const placed = new Set()
  function branch (group) {
    if (placed.has(group.id)) return []
    placed.add(group.id)
    const children = [
      ...(group.bookmarkGroupIds || []).map(id => byId.get(id)).filter(Boolean).flatMap(branch),
      ...(group.bookmarkIds || []).filter(id => items.delete(id)).map(leaf)
    ]
    return children.length ? [{ value: 'group:' + group.id, title: group.title, name: group.title, children }] : []
  }
  const all = new Map(items)
  const leaf = id => ({ value: id, title: title(all.get(id)), name: all.get(id).title || title(all.get(id)) })
  const tree = groups.filter(g => !nested.has(g.id)).flatMap(branch)
  return [...tree, ...[...items.keys()].map(leaf)]
}
