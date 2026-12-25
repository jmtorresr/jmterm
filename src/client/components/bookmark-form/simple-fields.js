/**
 * Which fields of a session form the Simple interface shows first, in order.
 * The rest stay in their tabs under "More options".
 */

const e = window.translate

const usual = [
  'title', 'host', 'port', 'path', 'baudRate', 'url',
  '__profile__', 'username', 'user', 'authType', '__auth__', 'password', 'category'
]

export function splitFields (tabs) {
  const [first, ...others] = tabs
  const rest = first.fields.filter(f => !usual.includes(f.name))
  return {
    basic: usual
      .map(name => first.fields.find(f => f.name === name))
      .filter(Boolean)
      .map(f => f.name === 'title' ? { ...f, label: e('simpleName') } : f),
    // `type` alone is not worth a tab, but it has to be in the form
    more: [{ ...first, fields: rest }, ...others]
  }
}
