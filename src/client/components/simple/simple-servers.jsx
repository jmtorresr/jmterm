/**
 * Server list of the Simple interface: the bookmark tree filtered from the top
 * bar, with everything else on the right click menu.
 */

import { useEffect, useRef, useState } from 'react'
import { auto } from 'manate/react'
import { Dropdown } from 'antd'
import TreeList from '../tree-list/tree-list'
import Modal from '../common/modal'
import { refsStatic } from '../common/ref'
import DeviceIcon from '../common/device-icon'
import { deviceKind, deviceKinds } from '../../common/device-kind.js'
import { canCopyConfig } from '../../common/config-copies.js'
import { defaultBookmarkGroupId, settingMap } from '../../common/constants'
import { devicesOf } from '../../common/copy-many.js'
import { openStates } from '../../common/open-sessions.js'

const e = window.translate
const divider = { type: 'divider' }

export default auto(function SimpleServers ({ store }) {
  const tree = useRef(null)
  const [selected, setSelected] = useState('')
  const [target, setTarget] = useState(null)
  const {
    listStyle, leftSidePanelWidth, expandedKeys, bookmarks, bookmarksMap,
    initLoadingData, simpleQuery
  } = store

  function connect (item) {
    store.setSimpleQuery('')
    store.openBookmarks([item.id])
  }

  useEffect(() => {
    // Enter opens the row the arrows are on, or the first match
    refsStatic.add('simple-servers', {
      handleSearchKey: event => tree.current?.handleKeyDown(event)
    })
    return () => refsStatic.remove('simple-servers')
  }, [])

  // with a session of that server open, a new copy can be taken too
  function openCopies (item) {
    const open = store.tabs.filter(t => t.srcId === item.id && t.status === 'success')
    const tab = open.find(t => t.id === store.activeTabId) || open[0]
    store.openConfigCopies(tab || item, tab?.id)
  }

  function remove (item, isGroup) {
    const mod = Modal.confirm({
      title: `${e('del')} "${item.title || item.host || ''}"?`,
      okText: e('del'),
      cancelText: e('cancel'),
      onCancel: () => mod.destroy(),
      onOk: () => {
        mod.destroy()
        if (isGroup) return store.delBookmarkGroup(item)
        store.onDelItem(item, settingMap.bookmarks)
        store.delItem(item, settingMap.bookmarks)
      }
    })
  }

  // the tree handlers expect the event of the icon they were written for
  const act = (name, ...args) => ({ domEvent }) => tree.current?.[name](domEvent, ...args)

  function emptyItems () {
    return [
      { key: 'new', label: e('newBookmark'), onClick: () => store.newBookmarkOfType('ssh') },
      { key: 'folder', label: e('simpleNewFolder'), onClick: () => tree.current?.handleNewBookmarkGroup() },
      divider,
      { key: 'expand', label: e('expandAll'), onClick: store.expandBookmarks },
      { key: 'collapse', label: e('collapseAll'), onClick: store.collapseBookmarks }
    ]
  }

  function groupItems (item) {
    const fixed = item.id === defaultBookmarkGroupId
    return [
      { key: 'new', label: e('simpleNewHere'), onClick: () => store.newBookmarkOfType('ssh', item.id) },
      { key: 'folder', label: e('simpleNewFolder'), onClick: () => tree.current?.addSubCat(null, item) },
      { key: 'open', label: e('openAll'), onClick: () => tree.current?.openAll(item) },
      ...(devicesOf(item.id, store.bookmarkGroups, bookmarksMap).length
        ? [{ key: 'copies', label: e('manyTitle'), onClick: () => store.openCopyMany({ groupId: item.id }) }]
        : []),
      divider,
      { key: 'rename', label: e('rename'), onClick: act('editItem', item, true) },
      {
        key: 'production',
        label: e(item.production ? 'unmarkProduction' : 'markProduction'),
        onClick: () => store.toggleProductionGroup(item.id)
      },
      ...(fixed
        ? []
        : [
            { key: 'move', label: e('simpleMove'), onClick: act('openMoveModal', item, true) },
            divider,
            { key: 'del', danger: true, label: e('del'), onClick: () => remove(item, true) }
          ])
    ]
  }

  function serverItems (item) {
    return [
      { key: 'connect', label: e('simpleConnect'), onClick: () => connect(item) },
      divider,
      { key: 'edit', label: e('edit'), onClick: act('editItem', item, false) },
      { key: 'duplicate', label: e('duplicate'), onClick: act('duplicateItem', item) },
      { key: 'move', label: e('simpleMove'), onClick: act('openMoveModal', item, false) },
      {
        key: 'favorite',
        label: e(item.favorite ? 'simpleUnfavorite' : 'simpleFavorite'),
        onClick: () => store.toggleFavorite(item.id)
      },
      {
        key: 'kind',
        label: e('simpleKind'),
        children: ['', ...deviceKinds].map(kind => ({
          key: 'kind-' + kind,
          className: (item.deviceKind || '') === kind ? 'simple-chosen' : '',
          icon: <DeviceIcon kind={kind || deviceKind({ ...item, deviceKind: '' })} />,
          label: e('kind_' + (kind || 'auto')),
          onClick: () => store.setDeviceKind(item.id, kind)
        }))
      },
      ...(!window.et.isWebApp && item.host ? [{ key: 'ping', label: e('netPingThis'), onClick: () => store.openNetTools(item.host) }] : []),
      ...(canCopyConfig(item) ? [{ key: 'copies', label: e('copiesTitle'), onClick: () => openCopies(item) }] : []),
      divider,
      { key: 'del', danger: true, label: e('del'), onClick: () => remove(item, false) }
    ]
  }

  function severalItems () {
    const list = tree.current
    return [
      { key: 'connect', label: e('simpleConnect'), onClick: list.handleConnectSelected },
      { key: 'copies', label: e('manyTitle'), onClick: () => store.openCopyMany({ ids: list.getSelectedIds() }) },
      { key: 'move', label: e('simpleMove'), onClick: list.handleMoveSelected },
      divider,
      { key: 'del', danger: true, label: e('del'), onClick: list.handleDeleteSelected }
    ]
  }

  function handleContextMenu (event) {
    const row = event.target.closest('.tree-item')
    if (!row) return setTarget(null)
    const id = row.getAttribute('data-item-id')
    const isGroup = row.getAttribute('data-is-group') === 'true'
    const chosen = tree.current?.getSelectedIds() || []
    if (!isGroup && chosen.length > 1 && chosen.includes(id)) {
      return setTarget({ several: true })
    }
    tree.current?.handleClearSelection()
    if (!isGroup) setSelected(id)
    setTarget({ id, isGroup })
  }

  function items () {
    if (!target) return emptyItems()
    if (target.several) return severalItems()
    const list = target.isGroup ? store.bookmarkGroups : bookmarks
    const item = list.find(d => d.id === target.id)
    if (!item) return emptyItems()
    return target.isGroup ? groupItems(item) : serverItems(item)
  }

  const props = {
    ref: tree,
    type: settingMap.bookmarks,
    staticList: true,
    hideSearch: true,
    filter: simpleQuery,
    bookmarks: bookmarks || [],
    bookmarksMap,
    bookmarkGroups: store.getBookmarkGroupsTotal(),
    bookmarkGroupTree: store.bookmarkGroupTree,
    expandedKeys,
    listStyle,
    leftSidePanelWidth,
    initLoadingData,
    activeItemId: selected,
    currentItemId: store.currentTab?.srcId,
    openStates: openStates(store.tabs),
    // touch screens have no double click
    onClickItem: store.isTouchDevice ? connect : item => setSelected(item.id),
    onDoubleClickItem: connect
  }
  return (
    <Dropdown menu={{ items: items() }} trigger={['contextMenu']}>
      <div className='simple-servers' onContextMenuCapture={handleContextMenu}>
        <TreeList {...props} />
      </div>
    </Dropdown>
  )
})
