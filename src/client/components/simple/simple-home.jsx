/**
 * Start page of the Simple interface: find a server, favourites and the last
 * ones used. It covers the sessions, which stay as they were.
 */

import { useEffect, useRef, useState } from 'react'
import { auto } from 'manate/react'
import { Checkbox, Input } from 'antd'
import { CodeOutlined, PlusOutlined, ReloadOutlined, SearchOutlined, StarFilled, StarOutlined } from '@ant-design/icons'
import DeviceIcon from '../common/device-icon'
import ItemIcon from '../common/item-icon'
import { getSessionLabel } from '../../common/session-label.js'
import { folderColor } from '../../common/device-kind.js'
import { sessionsToRecover } from '../../common/open-sessions.js'
import { findServers, recentServers, timeAgo } from '../../common/simple-home.js'

const e = window.translate

export default auto(function SimpleHome ({ store }) {
  const [query, setQuery] = useState('')
  const input = useRef(null)
  const { activeTabId } = store
  const openedOn = useRef(activeTabId)
  const { bookmarks, bookmarkGroups, config, tabs } = store
  const favorites = bookmarks.filter(b => b.favorite)
  const recent = config.disableConnectionHistory
    ? []
    : recentServers(store.history, bookmarks).filter(r => !r.bookmark?.favorite)
  const recover = sessionsToRecover(store.previousSessions, tabs, store.bookmarksMap)
  const text = query.trim()
  const found = text ? findServers(bookmarks, text) : []

  useEffect(() => {
    input.current?.focus({ preventScroll: true })
    // the tab in use does not change when it is clicked, so close it here
    const handleTab = event => {
      if (event.target.closest?.('.tabs .tab')) store.setSimpleHome(false)
    }
    document.addEventListener('click', handleTab)
    return () => document.removeEventListener('click', handleTab)
  }, [])

  // a session opened from anywhere, or another tab chosen, takes its place
  useEffect(() => {
    if (activeTabId !== openedOn.current) queueMicrotask(() => store.setSimpleHome(false))
  }, [activeTabId])

  function open (server) {
    store.setSimpleHome(false)
    if (server.bookmark) return store.openBookmarks([server.bookmark.id])
    store.onSelectHistory(server.tab)
  }

  function handleEnter (event) {
    if (event.nativeEvent.isComposing || !text) return
    if (found.length) return open({ bookmark: found[0] })
    store.newBookmarkOfType('ssh', '', { host: text })
  }

  function renderCard (server, detail) {
    const { bookmark, tab } = server
    const item = bookmark || tab
    const { name, address } = getSessionLabel(item, config.hideIP)
    return (
      <div
        className='simple-card' key={item.id}
        style={{ '--folder': folderColor(bookmarkGroups, item.id) || 'transparent' }}
      >
        <button type='button' className='simple-card-open' onClick={() => open(server)}>
          <ItemIcon icon={item.icon} size={24} fallback={<DeviceIcon item={item} />} />
          <span>
            <b className='elli'>{name}</b>
            <small className='elli'>{[address, detail].filter(Boolean).join(' · ')}</small>
          </span>
        </button>
        {bookmark && (
          <button
            type='button' className='simple-star' aria-pressed={!!bookmark.favorite}
            title={e(bookmark.favorite ? 'simpleUnfavorite' : 'simpleFavorite')}
            aria-label={e(bookmark.favorite ? 'simpleUnfavorite' : 'simpleFavorite')}
            onClick={() => store.toggleFavorite(bookmark.id)}
          >
            {bookmark.favorite ? <StarFilled /> : <StarOutlined />}
          </button>
        )}
      </div>
    )
  }

  function renderList (title, list) {
    return list.length > 0 && (
      <>
        <h2>{title}</h2>
        <div className='simple-cards'>{list}</div>
      </>
    )
  }

  const nothing = !favorites.length && !recent.length
  return (
    <div
      className='simple-home'
      style={{
        left: store.simplePanelWidth,
        top: store.topBarHeight + (tabs.length ? store.tabsHeight : 0)
      }}
    >
      <div className='simple-home-body'>
        <Input
          ref={input} size='large' prefix={<SearchOutlined />} allowClear
          className='simple-home-search'
          placeholder={e('simpleHomeSearch')} aria-label={e('simpleHomeSearch')}
          value={query}
          onChange={event => setQuery(event.target.value)}
          onPressEnter={handleEnter}
        />
        {text
          ? found.length
            ? renderList(e('simpleServers'), found.map(bookmark => renderCard({ bookmark })))
            : <p>{e('simpleHomeNone')}</p>
          : (
            <>
              {recover.length > 0 && (
                <button type='button' className='simple-card simple-card-open simple-recover' onClick={() => store.recoverSessions(recover)}>
                  <ReloadOutlined />
                  <span>
                    <b>{e('simpleRecover')}</b>
                    <small className='elli'>
                      {recover.map(id => getSessionLabel(store.bookmarksMap.get(id), config.hideIP).name).join(', ')}
                    </small>
                  </span>
                </button>
              )}
              {renderList(e('simpleFavorites'), favorites.map(bookmark => renderCard({ bookmark })))}
              {renderList(e('simpleRecent'), recent.map(r => renderCard(r, timeAgo(r.time, config.language))))}
              {nothing && <p>{e('simpleWelcomeHelp')}</p>}
              <h2>{e('simpleAlso')}</h2>
              <div className='simple-cards'>
                {store.hasNodePty && (
                  <button type='button' className='simple-card simple-card-open simple-home-local' onClick={() => { store.setSimpleHome(false); store.addTab() }}>
                    <CodeOutlined /> <b>{e('simpleLocalTerminal')}</b>
                  </button>
                )}
                <button type='button' className='simple-card simple-card-open' onClick={() => store.newBookmarkOfType('ssh')}>
                  <PlusOutlined /> <b>{e('simpleNewSession')}</b>
                </button>
              </div>
              {store.hasNodePty && (
                <Checkbox
                  checked={!!config.simpleStartTerminal}
                  onChange={event => store.setConfig({ simpleStartTerminal: event.target.checked })}
                >
                  {e('simpleStartTerminal')}
                </Checkbox>
              )}
            </>
            )}
      </div>
    </div>
  )
})
