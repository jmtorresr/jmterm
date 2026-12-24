/**
 * What is asked before it is pasted in a terminal: a long text, and one with
 * several lines, because every line runs as if Enter was pressed.
 */

const longText = 500

// a line copied together with its line break is still one line
export const pasteLines = text => text.trimEnd().split(/\r\n|\r|\n/).length

export const usesPasteWarning = config => config.confirmMultiLinePaste !== false

// a full-screen program, such as an editor, takes several lines as text
export function pasteNeedsConfirm (text, config, fullScreen = false) {
  if (!text) return false
  if (text.length > longText && !config.disableConfirmForLargeClipboardContent) return true
  return usesPasteWarning(config) && !fullScreen && pasteLines(text) > 1
}
