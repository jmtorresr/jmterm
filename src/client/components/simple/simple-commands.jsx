/**
 * Commands of the Simple interface: the user's own, and the usual questions
 * for the brand of the active session. One click runs them there.
 */

import { auto } from 'manate/react'
import { Button, Select } from 'antd'
import { EditOutlined, PlusOutlined } from '@ant-design/icons'
import { deviceCommands } from '../../common/device-commands.js'
import { deviceKind, isNetworkDevice } from '../../common/device-kind.js'
import { copiesKey, findVendor, knownVendors } from '../../common/config-copies.js'

const e = window.translate
const terminalTypes = ['', 'ssh', 'telnet', 'serial', 'local']

export default auto(function SimpleCommands ({ store }) {
  const tab = store.tabs.find(t => t.id === store.activeTabId)
  const ready = !!tab && terminalTypes.includes(tab.type || '') && tab.enableSsh !== false
  const own = store.config.configVendors || []
  const key = tab ? copiesKey(tab, store.bookmarksMap) : ''
  const saved = store.bookmarksMap.get(key)
  const device = saved || tab
  const network = ready && isNetworkDevice(device)
  const vendor = device?.configVendor
  // a server is asked as Linux; what is on this computer has its own shell
  const family = network || vendor ? vendor : tab?.host && deviceKind(device) !== 'windows' ? 'linux' : ''
  const suggested = (ready && deviceCommands[family]) || []

  function renderCommand (id, name, command, onRun, onEdit) {
    return (
      <div className='simple-command' key={id}>
        <button type='button' disabled={!ready} title={command} onClick={() => { store.setSimpleHome(false); onRun() }}>
          <span className='elli'>{name}</span>
          {command !== name && <code className='elli'>{command}</code>}
        </button>
        {onEdit && (
          <Button
            type='text' size='small' icon={<EditOutlined />}
            title={e('edit')} aria-label={`${e('edit')} ${name}`} onClick={onEdit}
          />
        )}
      </div>
    )
  }

  return (
    <div className='simple-commands'>
      {!ready && <p>{e('simpleCommandsClosed')}</p>}
      {network && saved && (
        <>
          <h3>{e('copiesVendor')}</h3>
          <Select
            className='simple-commands-vendor'
            aria-label={e('copiesVendor')}
            placeholder={e('copiesPickVendor')}
            showSearch
            optionFilterProp='label'
            value={findVendor(own, vendor)?.id}
            options={[...own, ...knownVendors].map(v => ({ value: v.id, label: v.name }))}
            onChange={id => store.setDeviceVendor(key, id)}
          />
        </>
      )}
      {suggested.length > 0 && <h3>{e('simpleSuggested')}</h3>}
      {suggested.map(({ key, command }) =>
        renderCommand(key, e('ask_' + key), command, () => store.runQuickCommand(command, false, tab.id))
      )}
      <h3>
        {e('simpleMyCommands')}
        <Button type='link' size='small' icon={<PlusOutlined />} onClick={() => store.newQuickCommand()}>
          {e('simpleAddCommand')}
        </Button>
      </h3>
      {store.currentQuickCommands.map(qm => {
        const text = qm.commands?.length
          ? qm.commands.map(c => c.command || c.value || '').filter(Boolean).join(' · ')
          : qm.command || ''
        return renderCommand(qm.id, qm.name, text, () => store.runQuickCommandItem(qm.id, [tab.id]), () => store.editQuickCommandItem(qm.id))
      })}
    </div>
  )
})
