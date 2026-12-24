/**
 * Left panel of the Simple interface: servers or files
 */

import { useEffect, useRef } from 'react'
import { auto } from 'manate/react'
import { Button, Checkbox } from 'antd'
import { PanelDragHandle } from '../common/drag-handle'
import SimpleServers from './simple-servers'
import SimpleCommands from './simple-commands'
import filesHost from './files-host'
import { filesWanted, hasPanelFiles, opensFiles } from '../../common/simple-ui.js'

const e = window.translate

export default auto(function SimplePanel ({ store }) {
  const files = useRef(null)
  const seen = useRef(null)
  const { tabs, activeTabId, simplePanelTab, simplePanelOpen, leftSidePanelWidth } = store
  const tab = tabs.find(t => t.id === activeTabId)
  const openFiles = !!store.config.simpleOpenFiles
  const ids = tabs.map(t => t.id).join()

  useEffect(() => {
    files.current.appendChild(filesHost)
  }, [])

  // With the setting on, connecting shows the files of that server; going back
  // to a tab that was already open leaves the panel as the user has it.
  // A write made inside an effect is missed by `auto`, which is between two
  // listeners at that moment, so it waits for the effects to finish.
  useEffect(() => {
    if (!ids) queueMicrotask(() => store.setSimplePanelTab('servers'))
    seen.current ||= new Set(ids.split(','))
    if (!tab || seen.current.has(tab.id)) return
    seen.current.add(tab.id)
    if (opensFiles(tab, openFiles)) queueMicrotask(() => store.setSimplePanelTab('files'))
  }, [activeTabId, ids])

  const showFiles = simplePanelTab === 'files'
  const available = hasPanelFiles(tab)
  const wanted = filesWanted(tab, openFiles, store.simpleFilesAsked)

  function renderTab (id, label) {
    const active = simplePanelTab === id
    return (
      <button
        type='button' role='tab' aria-selected={active}
        className={'simple-tab simple-tab-' + id}
        onClick={() => id === 'files' ? store.openSimpleFiles() : store.setSimplePanelTab(id)}
      >
        {e(label)}
      </button>
    )
  }

  return (
    <aside className='simple-panel' style={{ width: leftSidePanelWidth }} hidden={!simplePanelOpen}>
      <div className='simple-tabs' role='tablist'>
        {renderTab('servers', 'simpleServers')}
        {renderTab('files', 'simpleFiles')}
        {renderTab('commands', 'simpleCommands')}
      </div>
      {simplePanelTab === 'servers' && <SimpleServers store={store} />}
      {simplePanelTab === 'commands' && <SimpleCommands store={store} />}
      <div className='simple-files' ref={files} hidden={!showFiles || !wanted} />
      {showFiles && wanted && (
        <div className='simple-follow'>
          <Checkbox
            checked={!!store.config.simpleFollowTerminal}
            onChange={event => store.setConfig({ simpleFollowTerminal: event.target.checked })}
          >
            {e('simpleFollow')}
          </Checkbox>
        </div>
      )}
      {showFiles && available && !wanted && (
        <div className='simple-empty simple-ask-files'>
          <p>{e('simpleAskFiles')}</p>
          <Button type='primary' onClick={() => store.openSimpleFiles()}>{e('simpleOpenNow')}</Button>
          <Checkbox
            checked={openFiles}
            onChange={event => store.setConfig({ simpleOpenFiles: event.target.checked })}
          >
            {e('simpleOpenFiles')}
          </Checkbox>
        </div>
      )}
      {showFiles && !available && (
        <div className='simple-empty'>{e(tab?.pane === 'fileManager' || tab?.type === 'ftp' ? 'simpleFilesOpen' : tab ? 'simpleNoFiles' : 'simpleFilesEmpty')}</div>
      )}
      <PanelDragHandle
        min={200}
        max={store.maxLeftSidePanelWidth}
        value={leftSidePanelWidth}
        onResize={width => {
          store.setLeftSidePanelWidth(width)
          store.onResize()
        }}
      />
    </aside>
  )
})
