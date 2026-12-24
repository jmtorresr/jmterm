/**
 * Decisions of the optional Simple interface: one top bar, one left panel with
 * the servers or the files of the active session, and a status bar.
 *
 * Kept free of client constants so unit-ci can load it directly.
 */

// 44px: the native caption buttons are drawn over it on Windows
export const simpleBarHeight = 44
export const simpleBigBarHeight = 62
export const simpleTabsHeight = 40
export const simpleFollowHeight = 36

const isShell = tab => !tab.type || tab.type === 'ssh' || tab.type === 'local'

/** Can the left panel show the files of this session? */
export function hasPanelFiles (tab) {
  return !!tab && isShell(tab) && tab.enableSsh !== false &&
    tab.enableSftp !== false && tab.pane !== 'fileManager'
}

/** A session the Classic interface left on its files, seen instead of the terminal. */
export function showsFilePane (tab) {
  return !!tab && isShell(tab) && tab.enableSsh !== false && tab.pane === 'fileManager'
}

/**
 * May this session open its files? Some devices cannot take a file connection
 * next to the terminal, so a remote one waits until the user asks for them,
 * unless the setting says to open both.
 */
export function filesWanted (tab, openFiles, asked) {
  return hasPanelFiles(tab) && (!tab.host || !!openFiles || asked.includes(tab.id))
}

/** With the setting on, connecting moves the panel to the files. */
export function opensFiles (tab, openFiles) {
  return !!openFiles && hasPanelFiles(tab) && !!tab.host
}

/**
 * The toolbar above a terminal. Serial and telnet need their controls, and a
 * session left on its file pane by the Classic interface needs the way back.
 */
export function hidesSessionToolbar (tab, showTools) {
  return !showTools && isShell(tab) &&
    (tab.pane !== 'fileManager' || tab.enableSsh === false)
}

/** What "write in all" does when the open terminals or their folders change. */
export function broadcastState (targets, confirmed) {
  if (targets.length < 2) return 'few'
  return targets.some(t => t.production && !confirmed.has(t.tab.id)) ? 'production' : 'on'
}
