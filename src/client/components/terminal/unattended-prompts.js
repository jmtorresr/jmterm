/**
 * Sessions opened without anybody looking at them (copies of many devices).
 * What they ask is answered with "cancel" and noted: nobody trusted that key
 * or typed that password.
 */

const asked = new Map()

/** @returns {boolean} whether the question was for one of those sessions */
export function answerUnattended ({ id, tabId, options }) {
  if (!window.store?.tabs.some(t => t.id === tabId && t.unattended)) return false
  asked.set(tabId, options?.confirmResult === 'trust' ? 'trust' : 'password')
  window.et.commonWs?.s({ id, results: [] })
  return true
}

export const askedOf = tabId => asked.get(tabId) || ''
export const forgetAsked = tabId => asked.delete(tabId)
