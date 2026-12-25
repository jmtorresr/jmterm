/**
 * state changes of the Simple interface
 */

import * as ls from '../common/safe-local-storage'
import {
  paneMap,
  previousSessionsLsKey,
  settingMap,
  simplePanelOpenKey,
  splitMap
} from '../common/constants'
import getInitItem from '../common/init-setting-item'
import { getRightClickBehavior, rightClickBehaviors } from '../common/right-click-behavior'
import message from '../components/common/message'
import { getRunTargets, setConfirmedBroadcast } from '../common/production-guard.js'
import { confirmProduction } from '../components/production-guard/production-confirm'
import { broadcastState, showsFilePane } from '../common/simple-ui.js'
import { defaultTheme, defaultThemeBlack, defaultThemeLight } from '../common/theme-defaults'

const e = window.translate
let sources = new Set()
let confirmed = new Set()
let sessionsSeen = false

function terminals (store) {
  return getRunTargets(store.tabs.map(t => t.id), store)
}

function confirmFor (targets) {
  const ids = new Set(targets.map(t => t.tab.id))
  for (const id of sources) {
    if (!ids.has(id)) setConfirmedBroadcast(id)
  }
  for (const id of ids) setConfirmedBroadcast(id, targets)
  sources = ids
  confirmed = new Set(targets.filter(t => t.production).map(t => t.tab.id))
}

export default Store => {
  Store.prototype.setUiMode = function (uiMode) {
    const { store } = window
    store.stopSimpleBroadcast()
    store.splitPaneFocus = null
    if (uiMode === 'simple') {
      // files that were open instead of the terminal move to the left panel
      for (const tab of store.tabs.filter(showsFilePane)) {
        if (!store.simpleFilesAsked.includes(tab.id)) store.simpleFilesAsked.push(tab.id)
        if (tab.id === store.activeTabId) store.simplePanelTab = 'files'
        tab.pane = paneMap.terminal
      }
    }
    store.setConfig({ uiMode })
    store.triggerResize()
  }

  Store.prototype.setSimplePanelOpen = function (open) {
    const { store } = window
    ls.setItem(simplePanelOpenKey, open ? 'true' : 'false')
    store.simplePanelOpen = open
    if (!open) store.splitPaneFocus = null
    store.triggerResize()
  }

  Store.prototype.setSimplePanelTab = function (tab) {
    const { store } = window
    store.simplePanelTab = tab
    if (tab !== 'files') store.splitPaneFocus = null
  }

  Store.prototype.openSimpleFiles = function () {
    const { store } = window
    const id = store.activeTabId
    if (id && !store.simpleFilesAsked.includes(id)) store.simpleFilesAsked.push(id)
    store.setSimplePanelTab('files')
  }

  // The server list is filtered from the top bar.
  Store.prototype.setSimpleQuery = function (query) {
    const { store } = window
    store.simpleQuery = query
    if (!query) return
    store.setSimplePanelTab('servers')
    if (!store.simplePanelOpen) store.setSimplePanelOpen(true)
  }

  Store.prototype.newBookmarkOfType = function (type, groupId, values) {
    const { store } = window
    if (groupId) store.currentBookmarkGroupId = groupId
    store.openBookmarkEdit({ ...getInitItem([], settingMap.bookmarks), type, ...values })
  }

  Store.prototype.handleCloseSimpleForm = function () {
    const { store } = window
    store.simpleFormOpen = false
    store.setSettingItem({})
  }

  Store.prototype.toggleSimpleSplit = function () {
    const { store } = window
    if (store.layout !== splitMap.c1) {
      return store.setLayout(splitMap.c1)
    }
    if (store.tabs.length < 2) {
      return message.info(e('simpleSplitNeedsTwo'))
    }
    const { activeTabId } = store
    store.setLayout(splitMap.c2, false)
    store.distributeTabs(2)
    // The session in use stays in use, next to its neighbour in the tab order.
    const [left, right] = [0, 1].map(b => store.tabs.filter(t => t.batch === b))
    store.activeTabId0 = left[left.length - 1].id
    store.activeTabId1 = right[0].id
    store.fixActiveTabIds(2)
    // the neighbour takes the keyboard when it is drawn, so hand it back after
    setTimeout(() => store.changeActiveTabId(activeTabId), 100)
  }

  // the ready-made backgrounds of the menu, dark first
  Store.prototype.getSimpleThemes = function () {
    return [
      { id: defaultTheme().id, name: 'simpleDark' },
      { id: defaultThemeBlack().id, name: 'simpleBlack' },
      { id: defaultThemeLight().id, name: 'simpleLight' }
    ]
  }

  Store.prototype.setSimpleHome = function (open) {
    window.store.simpleHome = open
  }

  // What is open now, to offer it the next time. Until a server is opened, the
  // list of the previous time is kept.
  Store.prototype.rememberSessions = function () {
    const { store } = window
    const ids = store.tabs.filter(t => !t.unattended).map(t => t.srcId).filter(Boolean)
    if (store._config.disableConnectionHistory) {
      return window.localStorage.removeItem(previousSessionsLsKey)
    }
    sessionsSeen = sessionsSeen || ids.length > 0
    if (sessionsSeen) ls.safeSetItemJSON(previousSessionsLsKey, ids)
  }

  Store.prototype.recoverSessions = function (ids) {
    const { store } = window
    store.setSimpleHome(false)
    store.previousSessions = []
    store.openBookmarks(ids)
  }

  Store.prototype.toggleRightClickPaste = function () {
    const { store } = window
    if (getRightClickBehavior(store.config) === rightClickBehaviors.paste) {
      return store.setConfig({ rightClickBehavior: rightClickBehaviors.context })
    }
    // selecting a word with the same click would replace what is to be pasted
    store.setConfig({ rightClickBehavior: rightClickBehaviors.paste, rightClickSelectsWord: false })
    message.info(e('simplePasteRightTip'))
  }

  Store.prototype.toggleFavorite = function (id) {
    const { store } = window
    store.editItem(id, { favorite: !store.bookmarksMap.get(id)?.favorite }, settingMap.bookmarks)
  }

  Store.prototype.setDeviceKind = function (id, kind) {
    window.store.editItem(id, { deviceKind: kind }, settingMap.bookmarks)
  }

  Store.prototype.newQuickCommand = function () {
    const { store } = window
    store.settingTab = settingMap.quickCommands
    store.setSettingItem(getInitItem([], settingMap.quickCommands))
    store.openSettingModal()
  }

  Store.prototype.stopSimpleBroadcast = function () {
    const { store } = window
    if (!store.simpleBroadcast) return
    store.simpleBroadcast = false
    confirmFor([])
  }

  Store.prototype.toggleSimpleBroadcast = async function () {
    const { store } = window
    if (store.simpleBroadcast) {
      return store.stopSimpleBroadcast()
    }
    const { targets, needsConfirm } = terminals(store)
    if (targets.length < 2) {
      return message.info(e('simpleBroadcastNeedsTwo'))
    }
    if (needsConfirm && !await confirmProduction(targets)) return
    confirmFor(targets)
    store.simpleBroadcast = true
    store.syncSimpleBroadcast()
  }

  // Called when the tabs change: a production server opened later was never
  // agreed to, so it turns the mode off instead of joining in silence.
  Store.prototype.syncSimpleBroadcast = function () {
    const { store } = window
    if (!store.simpleBroadcast) return
    const { targets } = terminals(store)
    const state = broadcastState(targets, confirmed)
    if (state === 'on') return confirmFor(targets)
    store.stopSimpleBroadcast()
    if (state === 'production') message.warning(e('simpleBroadcastStopped'))
  }
}
