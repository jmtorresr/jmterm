/**
 * Send files to a device: turn a folder into a TFTP or FTP server for a while
 * and show what to type on the device
 */

import { useEffect, useState } from 'react'
import { auto } from 'manate/react'
import { Alert, Button, Checkbox, InputNumber, Radio, Select } from 'antd'
import { CopyOutlined, FolderOpenOutlined, LoginOutlined, PoweroffOutlined } from '@ant-design/icons'
import classnames from 'classnames'
import { filesize } from 'filesize'
import Modal from '../common/modal'
import { chooseSaveDirectory } from '../../common/choose-save-folder'
import { copy } from '../../common/clipboard'
import { copiesKey, knownVendors } from '../../common/config-copies.js'
import { safeGetItemJSON, safeSetItemJSON } from '../../common/safe-local-storage'
import { shareBrands, shareCommands } from '../../common/share-commands.js'
import { isWin } from '../../common/constants'
import './share-files.styl'

const e = window.translate
const savedKey = 'share-files'
const usualPort = { tftp: 69, ftp: 21 }
const knownErrors = ['folder', 'wide', 'port', 'used', 'denied']
const brandOptions = shareBrands.map(id => ({
  value: id,
  label: knownVendors.find(v => v.id === id)?.name || 'Linux'
}))

export default auto(function ShareFiles ({ store }) {
  const [opts, setOpts] = useState(() => ({ protocol: 'tftp', folder: '', ...safeGetItemJSON(savedKey, {}) }))
  const [port, setPort] = useState(null)
  const [write, setWrite] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [list, setList] = useState([])
  const [chosen, setChosen] = useState({})
  const share = store.fileShare
  const tab = store.tabs.find(t => t.id === store.activeTabId)
  const device = tab && (store.bookmarksMap.get(copiesKey(tab, store.bookmarksMap)) || tab)
  const host = tab?.host || ''
  const brand = chosen.brand || (shareBrands.includes(device?.configVendor) ? device.configVendor : opts.brand)
  const canWrite = tab?.status === 'success' && (tab.type === 'serial' || (!!host && ['', 'ssh', 'telnet'].includes(tab.type || '')))

  function save (change) {
    const next = { ...opts, ...change }
    setOpts(next)
    safeSetItemJSON(savedKey, next)
  }

  useEffect(() => {
    let gone = false
    async function look () {
      const res = await store.callShare('shareStatus', host)
      if (!gone) setList(res.addresses)
    }
    look()
    const timer = setInterval(look, 2000)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [host])

  async function handleFolder () {
    const folder = await chooseSaveDirectory({ defaultPath: opts.folder })
    if (!folder) return
    setError('')
    save({ folder })
  }

  async function call (name, ...args) {
    setBusy(true)
    setError('')
    const res = await store.callShare(name, ...args)
      .catch(err => ({ error: err.message }))
    setBusy(false)
    if (res?.error) setError(res.error)
  }

  const handleStart = () => call('startShare', { ...opts, port, write, host })
  const handleStop = () => call('stopShare')

  function renderForm () {
    return (
      <>
        <div className='share-row'>
          <span>{e('shareFolder')}</span>
          <Button icon={<FolderOpenOutlined />} className='share-folder' title={opts.folder} onClick={handleFolder}>
            <span className='elli'>{opts.folder || e('sharePickFolder')}</span>
          </Button>
        </div>
        <div className='share-row'>
          <span>{e('shareHow')}</span>
          <Radio.Group value={opts.protocol} onChange={event => { setPort(null); save({ protocol: event.target.value }) }}>
            {['tftp', 'ftp'].map(p => (
              <Radio key={p} value={p}>
                <b>{p.toUpperCase()}</b> <small>{e(p === 'tftp' ? 'shareTftp' : 'shareFtp')}</small>
              </Radio>
            ))}
          </Radio.Group>
        </div>
        <div className='share-row'>
          <span>{e('port')}</span>
          <InputNumber
            min={1} max={65535} precision={0} aria-label={e('port')}
            value={port || usualPort[opts.protocol]} onChange={setPort}
          />
        </div>
        <Checkbox className='share-write' checked={write} onChange={event => setWrite(event.target.checked)}>
          {e('shareWrite')}
          <small>{e('shareWriteHelp')}</small>
        </Checkbox>
        <p>{e(opts.protocol === 'tftp' ? 'shareOpenTftp' : 'shareOpenFtp')} {isWin && e('shareFirewall')}</p>
        <div className='share-end'>
          <Button type='primary' icon={<PoweroffOutlined />} loading={busy} disabled={!opts.folder} onClick={handleStart}>
            {e('shareStart')}
          </Button>
        </div>
      </>
    )
  }

  function renderCommand (label, command) {
    return (
      <div className='share-command'>
        <span>{label}</span>
        <div>
          <code>{command}</code>
          <Button icon={<CopyOutlined />} onClick={() => copy(command)}>{e('copy')}</Button>
          {canWrite && !command.includes('\n') && (
            <Button
              icon={<LoginOutlined />}
              onClick={() => { store.setSimpleHome(false); store.runQuickCommand(command, true, tab.id); store.handleCloseShareFiles() }}
            >
              {e('shareType')}
            </Button>
          )}
        </div>
      </div>
    )
  }

  function renderRunning () {
    const { files, events } = share
    const address = chosen.address || share.address || list[0]?.address || ''
    const file = files.some(f => f.name === chosen.file) ? chosen.file : files[0]?.name
    const isEmpty = files.find(f => f.name === file)?.size === 0
    const { get, put } = shareCommands(brand, { ...share, address }, file)
    return (
      <>
        <div className='share-on'>
          <i className='simple-dot success' />
          <div>
            <b>{e('shareIsOn')} {share.protocol.toUpperCase()} · {address || '?'}:{share.port}</b>
            <small className='elli' title={share.folder}>{share.folder}</small>
          </div>
          <Button danger icon={<PoweroffOutlined />} loading={busy} onClick={handleStop}>{e('shareStop')}</Button>
        </div>
        {share.password && (
          <p>{e('username')} <code>{share.user}</code> {e('password')} <code>{share.password}</code></p>
        )}
        {list.length > 1 && (
          <div className='share-row'>
            <span>{e('shareAddress')}</span>
            <Select
              aria-label={e('shareAddress')} value={address} popupMatchSelectWidth={false}
              options={list.map(d => ({ value: d.address, label: `${d.address} (${d.name})` }))}
              onChange={address => setChosen({ ...chosen, address })}
            />
          </div>
        )}
        <div className='share-row'>
          <span>{e('copiesVendor')}</span>
          <Select
            className='share-brand' aria-label={e('copiesVendor')} placeholder={e('copiesPickVendor')}
            value={brand} options={brandOptions}
            onChange={brand => { setChosen({ ...chosen, brand }); save({ brand }) }}
          />
        </div>
        <div className='share-row'>
          <span>{e('file')}</span>
          <Select
            className='share-file' aria-label={e('file')} placeholder={e('shareNoFiles')} showSearch
            value={file} options={files.map(f => ({ value: f.name, label: `${f.name} (${filesize(f.size)})` }))}
            onChange={file => setChosen({ ...chosen, file })}
          />
        </div>
        {isEmpty && <Alert type='warning' showIcon title={e('shareEmptyFile')} />}
        {get && renderCommand(e('shareGet'), get)}
        {put && renderCommand(e('sharePut'), put)}
        {brand && file && !get && <p>{e('shareNoCommand')}</p>}
        <h3>{e('shareActivity')}</h3>
        <div className='share-events' role='log'>
          {!events.length && <p>{e('shareNothing')}</p>}
          {events.map(({ id, time, ok, from, type, text }) => (
            <div key={id} className={classnames({ bad: !ok })}>
              <time>{new Date(time).toLocaleTimeString()}</time> <b>{from}</b>{' '}
              {e(ok ? 'shareDone_' + type : type === 'login' ? 'shareBadLogin' : 'shareFailed')} <span>{text}</span>
            </div>
          ))}
        </div>
        <p>{e('shareStaysOn')}</p>
      </>
    )
  }

  return (
    <Modal
      open width='min(680px, 94vw)' className='share-files' maskClosable={false}
      title={e('shareTitle')} onCancel={store.handleCloseShareFiles}
    >
      {error && (
        <Alert type='error' showIcon title={knownErrors.includes(error) ? e('shareError_' + error) : `${e('shareError_other')} ${error}`} />
      )}
      {share ? renderRunning() : renderForm()}
    </Modal>
  )
})
