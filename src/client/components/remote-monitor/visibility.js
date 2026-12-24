import { isNetworkDevice } from '../../common/device-kind.js'

export function getRemoteMonitorTab (store) {
  return store.tabs.find(tab => tab.id === store.activeTabId) || store.currentTab
}

export function isRemoteMonitorBarVisible (store) {
  const tab = getRemoteMonitorTab(store)
  // Read the pane explicitly so the Manate observer refreshes the global row
  // when an SSH tab switches between terminal and SFTP views.
  const pane = tab?.pane
  const isSsh = tab?.host && (
    tab.type === 'ssh' || tab.type === undefined
  )
  // a switch has no Linux shell to answer, and would only log the attempts
  const device = store.isSimpleUi && (store.bookmarksMap.get(tab?.srcId) || tab)
  return !!store.config.remoteMonitorBarEnabled &&
    !!isSsh &&
    !(device && isNetworkDevice(device)) &&
    tab.disableRemoteMonitoring !== true &&
    pane !== undefined &&
    !store.showModal &&
    !(store.rightPanelVisible && store.rightPanelTab === 'info')
}
