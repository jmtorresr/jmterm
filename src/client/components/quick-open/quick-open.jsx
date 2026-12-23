/**
 * Find a bookmark by typing and open it with enter
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { auto } from 'manate/react'
import classnames from 'classnames'
import Modal from '../common/modal'
import createName from '../../common/create-title'
import SessionLabel from '../session-label/session-label'
import { parseSearchKeywords } from '../../common/search-keywords.js'
import { searchQuickOpen } from '../../common/quick-open.js'
import './quick-open.styl'

const e = window.translate

export default auto(function QuickOpen ({ store }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const input = useRef(null)
  const list = useRef(null)
  const { bookmarks, bookmarkGroups } = store
  const results = useMemo(
    () => searchQuickOpen({ bookmarks, bookmarkGroups, query }),
    [bookmarks, bookmarkGroups, query]
  )

  // the native dialog focuses its first button while it opens
  useEffect(() => {
    input.current.focus()
  }, [])

  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index, query])

  const { include } = parseSearchKeywords(query)
  const { hideIP } = store._config

  function handleClose () {
    window.store.quickOpenVisible = false
  }

  function handleOpen (result) {
    if (!result) return
    handleClose()
    window.store.openBookmarks([result.bookmark.id])
  }

  function handleChange (ev) {
    setQuery(ev.target.value)
    setIndex(0)
  }

  function handleKeyDown (ev) {
    if (ev.nativeEvent.isComposing) return
    if (ev.key === 'Enter') {
      ev.preventDefault()
      handleOpen(results[index])
    } else if (results.length && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) {
      ev.preventDefault()
      const step = ev.key === 'ArrowDown' ? 1 : -1
      setIndex((index + step + results.length) % results.length)
    }
  }

  function renderItem (result, i) {
    const { bookmark, path, production } = result
    return (
      <div
        key={bookmark.id}
        id={`quick-open-${i}`}
        role='option'
        aria-selected={i === index}
        className={classnames('quick-open-item', {
          selected: i === index,
          'is-production': production
        })}
        title={createName(bookmark)}
        onClick={() => handleOpen(result)}
      >
        <SessionLabel item={bookmark} keyword={include} hideIP={hideIP} />
        {production && <span className='quick-open-sr'>{e('production')}</span>}
        <span className='quick-open-path elli'>{path.join(' / ')}</span>
      </div>
    )
  }

  return (
    <Modal
      open
      nativeDialog
      title={e('quickOpen')}
      onCancel={handleClose}
      width={620}
    >
      <input
        ref={input}
        className='quick-open-input'
        value={query}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={e('quickOpenPlaceholder')}
        role='combobox'
        aria-expanded
        aria-controls='quick-open-list'
        aria-activedescendant={results.length ? `quick-open-${index}` : undefined}
      />
      {results.length
        ? (
          <div className='quick-open-list' id='quick-open-list' role='listbox' ref={list}>
            {results.map(renderItem)}
          </div>
          )
        : <div className='quick-open-empty'>{e('quickOpenEmpty')}</div>}
    </Modal>
  )
})
