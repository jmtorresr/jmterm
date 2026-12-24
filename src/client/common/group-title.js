/**
 * Name of a folder as shown. The first one is stored as "default": the Simple
 * interface says it in words, unless it was renamed.
 */

export function groupTitle (group) {
  const title = group?.title || ''
  const app = globalThis.window
  return group?.id === 'default' && title.toLowerCase() === 'default' && app?.store?.isSimpleUi
    ? app.translate('defaultFolder')
    : title
}
