/**
 * Passwords: the ones with a name, which many servers share, and the ones
 * typed on the servers themselves
 */

import { useState } from 'react'
import { auto } from 'manate/react'
import { Button, Input, Popconfirm, TreeSelect } from 'antd'
import {
  CopyOutlined, DeleteOutlined, EditOutlined, KeyOutlined, PlusOutlined, SearchOutlined
} from '@ant-design/icons'
import Modal from '../common/modal'
import message from '../common/message'
import Password from '../common/password'
import LoginPassword from '../setting-panel/login-password'
import { copy } from '../../common/clipboard'
import createName from '../../common/create-title'
import { groupTitle } from '../../common/group-title.js'
import { loosePasswords, serverTree, usesCredential } from '../../common/saved-passwords.js'
import './saved-passwords.styl'

const e = window.translate
const countText = n => n === 1 ? e('passOneServer') : e('passServers').replace('{n}', n)

function Editor ({ value, tree, onSave, onCancel }) {
  const [data, setData] = useState(value)
  const change = part => setData({ ...data, ...part })
  const name = data.name.trim()
  const ready = name && data.password
  const save = () => ready && onSave({ ...data, name })
  return (
    <div className='pass-editor'>
      <label>
        <span>{e('simpleName')}</span>
        <Input
          autoFocus value={data.name} maxLength={60} placeholder={e('passNameHint')}
          onChange={event => change({ name: event.target.value })} onPressEnter={save}
        />
      </label>
      <label>
        <span>{e('username')}</span>
        <Input
          value={data.username} maxLength={128} placeholder={e('passUserHint')}
          onChange={event => change({ username: event.target.value })} onPressEnter={save}
        />
      </label>
      <label>
        <span>{e('password')}</span>
        <Password
          value={data.password} maxLength={1024} autoComplete='new-password'
          onChange={event => change({ password: event.target.value })} onPressEnter={save}
        />
      </label>
      <label>
        <span>{e('passUsedBy')}</span>
        <TreeSelect
          treeCheckable showCheckedStrategy={TreeSelect.SHOW_CHILD} treeNodeFilterProp='title' treeNodeLabelProp='name'
          maxTagCount={6} allowClear aria-label={e('passUsedBy')} placeholder={e('passPickServers')}
          value={data.servers} treeData={tree} onChange={servers => change({ servers })}
        />
      </label>
      <div className='pass-end'>
        <Button onClick={onCancel}>{e('cancel')}</Button>
        <Button type='primary' disabled={!ready} onClick={save}>{e('save')}</Button>
      </div>
    </div>
  )
}

export default auto(function SavedPasswords ({ store }) {
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const { bookmarks, profiles, bookmarkGroups } = store
  const names = new Map(bookmarks.map(b => [b.id, b.title || createName(b)]))
  const full = new Map(bookmarks.map(b => [b.id, createName(b).toLowerCase()]))
  const word = query.trim().toLowerCase()
  const matches = (ids, ...texts) => !word ||
    texts.some(t => (t || '').toLowerCase().includes(word)) || ids.some(id => full.get(id).includes(word))
  const saved = profiles
    .map(p => ({ ...p, servers: bookmarks.filter(b => usesCredential(b, p.id)).map(b => b.id) }))
    .filter(p => matches(p.servers, p.name, p.username))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
  const loose = loosePasswords(bookmarks).filter(g => matches(g.ids, g.username))

  function edit ({ key, id, name = '', username = '', password = '', servers }) {
    setEditing({ key, id, name, username, password, servers })
  }

  function handleSave ({ key, ...values }) {
    store.saveCredential(values)
    setEditing(null)
    message.success(e('saved'))
  }

  function renderEditor () {
    return (
      <Editor
        key={editing.key} value={editing} onSave={handleSave} onCancel={() => setEditing(null)}
        tree={serverTree(bookmarkGroups.map(g => ({ ...g, title: groupTitle(g) })), bookmarks, createName)}
      />
    )
  }

  function renderRow (key, { name, username, password, servers }, buttons) {
    if (editing?.key === key) return <div key={key}>{renderEditor()}</div>
    const who = servers.map(id => names.get(id)).join(', ')
    return (
      <div className='pass-row' key={key}>
        <KeyOutlined />
        <div>
          <b className='elli'>{name || username || e('passNoUser')}</b>
          <small className='elli' title={who}>
            {name && username ? username + ' · ' : ''}{countText(servers.length)}{who && ': ' + who}
          </small>
        </div>
        {password && (
          <Button
            type='text' icon={<CopyOutlined />} title={e('passCopy')} aria-label={`${e('passCopy')} ${name || username}`}
            onClick={() => copy(password)}
          />
        )}
        {buttons}
      </div>
    )
  }

  function renderSaved (item) {
    const { id, name, servers } = item
    return renderRow(id, item, (
      <>
        <Button
          type='text' icon={<EditOutlined />} title={e('edit')} aria-label={`${e('edit')} ${name}`}
          onClick={() => edit({ ...item, key: id })}
        />
        <Popconfirm
          title={e(servers.length ? 'passDelUsed' : 'passDel')} okText={e('del')} cancelText={e('cancel')}
          onConfirm={() => store.delCredential(id)}
        >
          <Button type='text' icon={<DeleteOutlined />} title={e('del')} aria-label={`${e('del')} ${name}`} />
        </Popconfirm>
      </>
    ))
  }

  function renderLoose ({ key, username, password, ids }) {
    return renderRow(key, { username, password, servers: ids }, (
      <Button size='small' onClick={() => edit({ key, username, password, servers: ids })}>{e('passGiveName')}</Button>
    ))
  }

  return (
    <Modal
      open width='min(720px, 94vw)' className='saved-passwords' maskClosable={!editing}
      title={e('passTitle')} onCancel={store.handleClosePasswords}
    >
      <div className='pass-top'>
        <Input
          prefix={<SearchOutlined />} allowClear placeholder={e('passSearch')} aria-label={e('passSearch')}
          value={query} onChange={event => setQuery(event.target.value)}
        />
        <Button type='primary' icon={<PlusOutlined />} onClick={() => edit({ key: 'new', servers: [] })}>
          {e('passNew')}
        </Button>
      </div>
      <p>{e('passHelp')}</p>
      {editing?.key === 'new' && renderEditor()}
      <div className='pass-list'>
        {saved.map(renderSaved)}
        {!saved.length && !editing && <p>{e(word ? 'notFoundContent' : 'passNone')}</p>}
        {loose.length > 0 && <h3>{e('passLoose')}</h3>}
        {loose.length > 0 && <p>{e('passLooseHelp')}</p>}
        {loose.map(renderLoose)}
      </div>
      {!window.et.isWebApp && (
        <footer>
          <label htmlFor='pass-lock'>{e('passLock')}<small>{e('passLockHelp')}</small></label>
          <LoginPassword id='pass-lock' />
        </footer>
      )}
    </Modal>
  )
})
