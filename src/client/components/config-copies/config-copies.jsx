/**
 * Dated configuration copies of a device: take one, look at it, compare two
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { auto } from 'manate/react'
import { Alert, Button, Checkbox, Popconfirm, Select } from 'antd'
import {
  DeleteOutlined, DownloadOutlined, EditOutlined, PlusOutlined, SaveOutlined
} from '@ant-design/icons'
import Modal from '../common/modal'
import message from '../common/message'
import { refs } from '../common/ref'
import download from '../../common/download'
import { loadTerminal } from '../terminal/xterm-loader.js'
import {
  commandLines, diffLines, findVendor, knownVendors, withContext
} from '../../common/config-copies.js'
import { captureConfig } from './capture.js'
import VendorForm from './vendor-form'
import './config-copies.styl'

const e = window.translate
const dateFormat = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
const when = date => new Date(date).toLocaleString(undefined, dateFormat)

export default auto(function ConfigCopies ({ store }) {
  const { key, tabId, title } = store.configCopiesOf
  const own = store.config.configVendors || []
  const [vendorId, setVendorId] = useState(store.bookmarksMap.get(key)?.configVendor)
  const [copies, setCopies] = useState([])
  const [marked, setMarked] = useState([])
  const [editing, setEditing] = useState(null)
  const [reading, setReading] = useState(null)
  const [problem, setProblem] = useState(null)
  const work = useRef(null)
  const vendor = findVendor(own, vendorId)
  const isOwn = own.some(v => v.id === vendorId)
  const connected = store.tabs.find(t => t.id === tabId)?.status === 'success'

  function show (list) {
    setCopies(list)
    setMarked(list.slice(0, 2).map(c => c.id))
  }

  useEffect(() => {
    let gone = false
    store.listConfigCopies(key).then(list => { if (!gone) show(list) })
    return () => {
      gone = true
      work.current?.abort()
    }
  }, [key])

  function handleVendor (id) {
    setProblem(null)
    setVendorId(id)
    store.setDeviceVendor(key, id)
  }

  function handleSaveVendor (values) {
    setEditing(null)
    handleVendor(store.saveConfigVendor(values))
  }

  function handleDelVendor () {
    store.delConfigVendor(vendorId)
    handleVendor(undefined)
  }

  async function handleTake () {
    const session = refs.get('term-' + tabId)
    if (!session?.attachAddon) return
    const abort = new AbortController()
    work.current = abort
    setProblem(null)
    setReading(0)
    try {
      const { text, error } = await captureConfig({
        term: session.term,
        listen: session.attachAddon.addDataTap,
        send: data => session.attachAddon._sendData(data),
        commands: commandLines(vendor.commands),
        Terminal: await loadTerminal(),
        signal: abort.signal,
        onLines: setReading
      })
      if (error) return setProblem({ code: error, text })
      const res = await store.addConfigCopy(key, { text, vendor: vendor.name })
      show(res.copies)
      message.success(e(res.unchanged ? 'copiesUnchanged' : 'copiesSaved'))
    } catch (err) {
      if (err.code !== 'cancelled') setProblem({ code: err.code || 'other', text: err.code ? '' : err.message })
    } finally {
      if (work.current === abort) {
        work.current = null
        setReading(null)
      }
    }
  }

  function handleMark (id, checked) {
    setMarked(checked ? [...marked, id].slice(-2) : marked.filter(d => d !== id))
  }

  async function handleDelete (id) {
    show(await store.delConfigCopy(key, id))
  }

  const chosen = copies.filter(c => marked.includes(c.id))
  const rows = useMemo(() => {
    if (chosen.length !== 2) return null
    // the list goes from new to old
    return withContext(diffLines(chosen[1].text, chosen[0].text))
  }, [chosen.map(c => c.id).join()])
  const changes = rows?.filter(r => r.type !== ' ').length

  function exportCopy ({ date, text }) {
    const day = new Date(date).toISOString().slice(0, 16).replace(/[T:]/g, '-')
    return download(`${title.replace(/[^\p{L}\p{N}._-]+/gu, '-')}-${day}.txt`, text)
  }

  function renderVendor () {
    const option = v => ({ value: v.id, label: v.name })
    const options = [
      ...(own.length ? [{ label: e('copiesOwnVendors'), options: own.map(option) }] : []),
      { label: e('copiesKnownVendors'), options: knownVendors.map(option) }
    ]
    return (
      <div className='config-copies-vendor'>
        <Select
          className='config-vendor-select'
          aria-label={e('copiesVendor')}
          placeholder={e('copiesPickVendor')}
          showSearch
          optionFilterProp='label'
          value={vendor?.id}
          options={options}
          onChange={handleVendor}
          disabled={reading !== null}
        />
        <Button
          icon={<PlusOutlined />}
          onClick={() => setEditing({ name: '', commands: vendor?.commands || '' })}
        >
          {e('copiesAddVendor')}
        </Button>
        {isOwn && (
          <>
            <Button icon={<EditOutlined />} title={e('edit')} aria-label={e('edit')} onClick={() => setEditing(vendor)} />
            <Popconfirm
              title={e('copiesDelVendor')} okText={e('del')} cancelText={e('cancel')}
              onConfirm={handleDelVendor}
            >
              <Button icon={<DeleteOutlined />} title={e('del')} aria-label={e('del')} />
            </Popconfirm>
          </>
        )}
        <span className='config-copies-gap' />
        {reading === null
          ? (
            <Button
              type='primary' icon={<SaveOutlined />} className='config-copies-take'
              disabled={!vendor || !connected} onClick={handleTake}
            >
              {e('copiesTake')}
            </Button>
            )
          : (
            <Button onClick={() => work.current?.abort()}>
              {e('copiesReading').replace('{n}', reading)} · {e('cancel')}
            </Button>
            )}
      </div>
    )
  }

  function renderHelp () {
    if (!connected) return <p>{e('copiesNotConnected')}</p>
    if (!vendor) return <p>{e('copiesPickHelp')}</p>
    return (
      <p>
        {e('copiesWillType')} {commandLines(vendor.commands).map(c => <code key={c}>{c}</code>)}
      </p>
    )
  }

  function renderView () {
    if (!copies.length) return <p className='config-copies-none'>{e('copiesNone')}</p>
    if (rows) {
      return (
        <>
          <h3>
            {when(chosen[1].date)} → {when(chosen[0].date)}: {changes
              ? e('copiesChanges').replace('{n}', changes)
              : e('copiesNoChanges')}
          </h3>
          {changes > 0 && (
            <pre tabIndex={0}>
              {rows.map((r, i) => r.skipped
                ? <i key={i} className='skipped'>{e('copiesSkipped').replace('{n}', r.skipped)}</i>
                : <i key={i} className={{ '+': 'added', '-': 'removed' }[r.type]}>{r.type} {r.text}</i>)}
            </pre>
          )}
        </>
      )
    }
    if (chosen.length) {
      return (
        <>
          <h3>{when(chosen[0].date)}</h3>
          <pre tabIndex={0} className='config-copies-text'>{chosen[0].text}</pre>
        </>
      )
    }
    return <p className='config-copies-none'>{e('copiesMark')}</p>
  }

  function renderCopy (copy) {
    const { id, date, checked, text, vendor } = copy
    return (
      <div className='config-copy' key={id}>
        <Checkbox checked={marked.includes(id)} onChange={event => handleMark(id, event.target.checked)}>
          <b>{when(date)}</b>
          <small>
            {e('copiesLines').replace('{n}', text.split('\n').length)} · {vendor}
            {checked && <><br />{e('copiesChecked')} {when(checked)}</>}
          </small>
        </Checkbox>
        <Button
          size='small' type='text' icon={<DownloadOutlined />}
          title={e('export')} aria-label={e('export')} onClick={() => exportCopy(copy)}
        />
        <Popconfirm
          title={e('copiesDel')} okText={e('del')} cancelText={e('cancel')}
          onConfirm={() => handleDelete(id)}
        >
          <Button size='small' type='text' icon={<DeleteOutlined />} title={e('del')} aria-label={e('del')} />
        </Popconfirm>
      </div>
    )
  }

  const { cloudBackup = {} } = store.config
  return (
    <Modal
      open
      width='min(1040px, 94vw)'
      className='config-copies'
      maskClosable={reading === null}
      title={`${e('copiesTitle')} · ${title}`}
      onCancel={store.handleCloseConfigCopies}
    >
      {renderVendor()}
      {editing
        ? <VendorForm key={editing.id || 'new'} vendor={editing} onSave={handleSaveVendor} onCancel={() => setEditing(null)} />
        : renderHelp()}
      {problem && (
        <Alert
          type='error' showIcon closable onClose={() => setProblem(null)}
          title={e('copiesError_' + problem.code)}
          description={problem.text && <pre>{problem.text.slice(0, 1500)}</pre>}
        />
      )}
      <div className='config-copies-body'>
        <div className='config-copies-list'>
          {copies.length > 1 && <p>{e('copiesMark')}</p>}
          {copies.map(renderCopy)}
        </div>
        <div className='config-copies-view'>{renderView()}</div>
      </div>
      <footer>
        <span>{e('copiesSecret')}</span>
        {cloudBackup.repo && (
          <Checkbox
            checked={!!cloudBackup.configCopies}
            onChange={event => store.setCloudBackupConfigCopies(event.target.checked)}
          >
            {e('copiesInCloud')}
          </Checkbox>
        )}
      </footer>
    </Modal>
  )
})
