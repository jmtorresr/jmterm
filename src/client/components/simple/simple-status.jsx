/**
 * Status of the active session, first thing in the footer of the Simple interface
 */

import { auto } from 'manate/react'
import { DashboardOutlined, SaveOutlined } from '@ant-design/icons'
import classnames from 'classnames'
import { getSessionLabel } from '../../common/session-label.js'
import { canCopyConfig } from '../../common/config-copies.js'
import { isNetworkDevice } from '../../common/device-kind.js'
import { isProductionTab } from '../../common/production-guard.js'

const e = window.translate

export default auto(function SimpleStatus ({ store }) {
  const tab = store.tabs.find(t => t.id === store.activeTabId)
  if (!tab) {
    return <div className='simple-status'>{e('simpleNoSessions')}</div>
  }
  const { name, address } = getSessionLabel(tab, store.config.hideIP)
  const monitor = !!store.config.remoteMonitorBarEnabled
  const canMonitor = tab.host && (!tab.type || tab.type === 'ssh') &&
    !isNetworkDevice(store.bookmarksMap.get(tab.srcId) || tab)
  return (
    <div className='simple-status'>
      <i className={classnames('simple-dot', tab.status)} />
      <b className='elli'>{name || e('simpleLocalTerminal')}</b>
      {address && <span className='elli'>{address}</span>}
      {isProductionTab(tab, store) && <span className='simple-production'>{e('production')}</span>}
      {store.simpleBroadcast && <b className='simple-writing'>{e('simpleBroadcasting')}</b>}
      {canMonitor && (
        <button
          type='button' className='simple-btn simple-monitor' aria-pressed={monitor}
          onClick={() => store.setConfig({ remoteMonitorBarEnabled: !monitor })}
        >
          <DashboardOutlined /> <span className='simple-label'>{e('simpleMonitor')}</span>
        </button>
      )}
      {canCopyConfig(tab) && (
        <button
          type='button' className='simple-btn simple-copies' title={e('copiesTitle')}
          onClick={() => store.openConfigCopies(tab, tab.id)}
        >
          <SaveOutlined /> <span className='simple-label'>{e('copiesTitle')}</span>
        </button>
      )}
    </div>
  )
})
