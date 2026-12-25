/**
 * Copies of the configuration of a folder of devices, or of the chosen ones,
 * and what changed on each since the copy before
 */

import { useEffect, useRef, useState } from 'react'
import { auto } from 'manate/react'
import { Alert, Button, Checkbox, Select } from 'antd'
import { CheckOutlined, CloseOutlined, EditOutlined, LoadingOutlined, SaveOutlined } from '@ant-design/icons'
import classnames from 'classnames'
import Modal from '../common/modal'
import message from '../common/message'
import { groupTitle } from '../../common/group-title.js'
import { canCopyConfig, findVendor, knownVendors } from '../../common/config-copies.js'
import { atOnce, copyAll, copyResult, devicesOf } from '../../common/copy-many.js'
import { getSessionLabel } from '../../common/session-label.js'
import { readServer } from './copy-session.js'
import './config-copies.styl'

const e = window.translate
const busyStates = ['connecting', 'reading']
const icons = {
  first: <CheckOutlined />,
  same: <CheckOutlined />,
  changed: <EditOutlined />,
  failed: <CloseOutlined />,
  connecting: <LoadingOutlined />,
  reading: <LoadingOutlined />
}

export default auto(function CopyMany ({ store }) {
  const { bookmarksMap, bookmarkGroups } = store
  const given = store.copyManyOf
  const [groupId, setGroupId] = useState(given.groupId)
  const [skipped, setSkipped] = useState([])
  const [results, setResults] = useState({})
  const [running, setRunning] = useState(false)
  const [stopped, setStopped] = useState('')
  const work = useRef(null)
  useEffect(() => () => work.current?.abort(), [])

  const own = store.config.configVendors || []
  const vendorOf = id => findVendor(own, bookmarksMap.get(id)?.configVendor)
  const ids = groupId
    ? devicesOf(groupId, bookmarkGroups, bookmarksMap)
    : (given.ids || []).filter(id => canCopyConfig(bookmarksMap.get(id)) && bookmarksMap.get(id).type !== 'serial')
  const ready = ids.filter(id => vendorOf(id))
  const chosen = ready.filter(id => !skipped.includes(id))
  const unknown = ids.filter(id => !vendorOf(id))
  const vendorOptions = [
    ...(own.length ? [{ label: e('copiesOwnVendors'), options: own.map(v => ({ value: v.id, label: v.name })) }] : []),
    { label: e('copiesKnownVendors'), options: knownVendors.map(v => ({ value: v.id, label: v.name })) }
  ]
  const groupOptions = bookmarkGroups
    .map(g => ({ value: g.id, label: groupTitle(g), n: devicesOf(g.id, bookmarkGroups, bookmarksMap).length }))
    .filter(g => g.n)
    .map(({ value, label, n }) => ({ value, label: `${label} (${n})` }))
  const states = ids.map(id => results[id]).filter(Boolean)
  const count = state => states.filter(r => r.state === state).length
  const failed = ids.filter(id => results[id]?.state === 'failed')
  const ended = states.filter(r => r.state && !busyStates.includes(r.state)).length

  function handleGroup (id) {
    setGroupId(id)
    setSkipped([])
    setResults({})
    setStopped('')
  }

  const note = (id, result) => setResults(old => ({ ...old, [id]: result }))

  async function run (list) {
    const abort = new AbortController()
    work.current = abort
    setStopped('')
    setResults(old => ({ ...old, ...Object.fromEntries(list.map(id => [id, undefined])) }))
    setRunning(true)
    const why = await copyAll({
      ids: list,
      signal: abort.signal,
      onResult: note,
      take: async id => {
        const vendor = vendorOf(id)
        const text = await readServer({ id, vendor, signal: abort.signal, onStep: step => note(id, step) })
        return copyResult(await store.addConfigCopy(id, { text, vendor: vendor.name }))
      }
    })
    work.current = null
    setRunning(false)
    setStopped(why)
  }

  function handleClose () {
    if (running) return message.info(e('manyCancelFirst'))
    store.handleCloseCopyMany()
  }

  function handleBrandForAll (vendor) {
    for (const id of unknown) store.setDeviceVendor(id, vendor)
  }

  function renderState (id) {
    const { state, n, code, text } = results[id] || {}
    if (!state) return running && chosen.includes(id) && !(id in results && results[id]) ? <small>{e('manyWaiting')}</small> : null
    const label = state === 'failed'
      ? e('copiesError_' + code)
      : e({ changed: 'copiesChanges', reading: 'copiesReading' }[state] || 'many_' + state).replace('{n}', n)
    return (
      <span className={classnames('many-state', state)} title={text || undefined}>
        {icons[state]} {label}
      </span>
    )
  }

  function renderDevice (id) {
    const item = bookmarksMap.get(id)
    const { name, address } = getSessionLabel(item, store.config.hideIP)
    const vendor = vendorOf(id)
    const { state } = results[id] || {}
    return (
      <div className='many-device' key={id}>
        <Checkbox
          checked={chosen.includes(id)} disabled={running || !vendor}
          onChange={event => setSkipped(event.target.checked ? skipped.filter(d => d !== id) : [...skipped, id])}
        >
          <b className='elli'>{name}</b>
          {address && address !== name && <small className='elli'>{address}</small>}
        </Checkbox>
        <Select
          size='small' showSearch optionFilterProp='label' popupMatchSelectWidth={false}
          aria-label={`${e('copiesVendor')} ${name}`} placeholder={e('copiesPickVendor')}
          value={vendor?.id} options={vendorOptions} disabled={running}
          onChange={vendor => store.setDeviceVendor(id, vendor)}
        />
        <div className='many-result' role='status'>{renderState(id)}</div>
        {['first', 'same', 'changed'].includes(state)
          ? <Button size='small' type='link' onClick={() => store.openConfigCopies(item)}>{e('manySee')}</Button>
          : <span />}
      </div>
    )
  }

  function renderSummary () {
    if (!ended) return <p>{e('manyHelp').replace('{n}', atOnce)}</p>
    return (
      <p className='many-summary' role='status'>
        {running && <b>{e('manyProgress').replace('{n}', ended).replace('{all}', states.length + ids.filter(id => chosen.includes(id) && !results[id]).length)} · </b>}
        {['changed', 'same', 'first', 'failed'].filter(count).map(s => e('manyCount_' + s).replace('{n}', count(s))).join(' · ')}
      </p>
    )
  }

  return (
    <Modal
      open width='min(860px, 94vw)' className='config-copies copy-many' maskClosable={false}
      title={e('manyTitle')} onCancel={handleClose}
    >
      <div className='config-copies-vendor'>
        <Select
          className='many-group' showSearch optionFilterProp='label' aria-label={e('shareFolder')}
          placeholder={ids.length ? e('selectedCount').replace('{n}', ids.length) : e('manyPickFolder')}
          value={groupId || undefined} options={groupOptions} disabled={running} onChange={handleGroup}
        />
        {unknown.length > 0 && (
          <Select
            className='many-brand' showSearch optionFilterProp='label' aria-label={e('manyBrandForAll')}
            placeholder={e('manyBrandForAll').replace('{n}', unknown.length)}
            value={null} options={vendorOptions} disabled={running} onChange={handleBrandForAll}
          />
        )}
        <span className='config-copies-gap' />
        {!running && failed.length > 0 && (
          <Button onClick={() => run(failed.filter(id => chosen.includes(id)))}>{e('manyRetry')}</Button>
        )}
        {running
          ? <Button className='many-cancel' onClick={() => work.current?.abort()}>{e('cancel')}</Button>
          : (
            <Button type='primary' icon={<SaveOutlined />} className='many-start' disabled={!chosen.length} onClick={() => run(chosen)}>
              {e('manyStart').replace('{n}', chosen.length)}
            </Button>
            )}
      </div>
      {renderSummary()}
      {stopped === 'rejected' && <Alert type='warning' showIcon title={e('manyRejected')} />}
      <div className='many-list'>
        {ids.map(renderDevice)}
        {!ids.length && <p className='config-copies-none'>{e(groupId ? 'manyNone' : 'manyPickFolder')}</p>}
      </div>
      <footer><span>{e('copiesSecret')}</span></footer>
    </Modal>
  )
})
