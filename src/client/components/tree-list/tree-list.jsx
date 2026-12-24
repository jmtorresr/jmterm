/**
 * tree list for bookmarks
 */

import React from 'react'
import { Component } from 'manate/react/class-components'
import { LoadingOutlined } from '@ant-design/icons'
import { uniq, filter, pick } from 'lodash-es'
import {
  maxBookmarkGroupTitleLength,
  defaultBookmarkGroupId,
  settingMap,
  treeSortLsKey
} from '../../common/constants'
import { getItemJSON, setItemJSON } from '../../common/safe-local-storage'
import findParentBySel from '../../common/find-parent'
import { groupDropRules, resolveTreeDrop, applyTreeDrop } from './tree-list-drop.js'
import copy from 'json-deep-copy'
import NewButtonsGroup from './bookmark-toolbar'
import findBookmarkGroupId from '../../common/find-bookmark-group-id'
import getInitItem from '../../common/init-setting-item'
import { groupTitle } from '../../common/group-title.js'
import uid from '../../common/uid'
import { action } from 'manate'
import './tree-list.styl'
import TreeListRow from './tree-list-row'
import TreeListEditorOverlay from './tree-list-editor-overlay.jsx'
import TreeSearch from './tree-search'
import VirtualTreeList from './virtual-tree-list'
import TreeListSelectionBar from './tree-list-selection-bar'
import { nextSelection, moveToGroup } from './tree-list-select.js'
import Modal from '../common/modal'
import { buildVisibleTreeRows, getRowKey } from './tree-list-rows'
import { getRandomDefaultColor } from '../../common/rand-hex-color.js'
import {
  treeEditorRowHeight,
  treeGroupPaddingPx,
  treeIndentPx,
  treeRowHeight
} from './tree-list-layout'

const e = window.translate
// opening more than this at once is asked first
const maxOpenUnasked = 10
const treeDragType = 'application/x-electerm-tree-item'

export default class ItemListTree extends Component {
  constructor (props) {
    super(props)
    this.state = {
      ready: false,
      keyword: (props.filter || '').trim(),
      parentId: '',
      showNewBookmarkGroupForm: false,
      bookmarkGroupTitle: '',
      bookmarkGroupColor: '',
      bookmarkGroupIcon: '',
      categoryTitle: '',
      categoryColor: '',
      categoryIcon: '',
      categoryId: '',
      selectedRowKey: '',
      // bookmarks chosen with ctrl or shift, empty for a plain click
      selectedIds: [],
      sort: getItemJSON(treeSortLsKey, null)
    }
    this.listRef = React.createRef()
  }

  onSubmit = false

  onSubmitEdit = false

  componentDidMount () {
    this.timer = setTimeout(() => {
      this.setState({
        ready: true
      })
    }, 0)
  }

  componentDidUpdate (prevProps) {
    // the Simple interface filters the list from its top bar
    const { filter } = this.props
    if (filter !== undefined && filter !== prevProps.filter) this.handleChange(filter)
  }

  componentWillUnmount () {
    clearTimeout(this.timer)
  }

  scrollTreeToTop = () => {
    const listWrap = this.listRef.current
    if (listWrap) {
      listWrap.scrollTop = 0
    }
  }

  onCancelMoveItem = () => {
    this.setState({
      openMoveModal: false,
      moveItem: null,
      moveItemIsGroup: false
    })
  }

  onExpandKey = group => {
    const {
      expandedKeys
    } = window.store
    expandedKeys.push(group.id)
    this.onExpand()
  }

  onUnExpandKey = group => {
    const {
      expandedKeys
    } = window.store
    const index = expandedKeys.findIndex(
      d => d === group.id
    )
    if (index < 0) {
      return
    }
    expandedKeys.splice(index, 1)
    this.onExpand(expandedKeys)
  }

  handleChange = keyword => {
    this.setState({
      keyword: keyword.trim(),
      selectedRowKey: '',
      // never act on rows the filter hides
      selectedIds: []
    })
  }

  handleSortChange = sort => {
    setItemJSON(treeSortLsKey, sort)
    this.setState({ sort })
  }

  // arrow keys / enter while the search box has focus: only the matching rows
  // are in play
  handleKeyDown = (e) => {
    const { keyword } = this.state
    if (!keyword) return
    this.handleRowKeyDown(e, true)
  }

  // the same keys once the list itself has focus (a click anywhere in it gives
  // it focus), now over every visible row, categories included
  handleListKeyDown = (e) => {
    // the inline category/group editor is rendered inside the list, typing in it
    // must never be read as navigation
    const { tagName, isContentEditable } = e.target
    if (
      tagName === 'INPUT' ||
      tagName === 'TEXTAREA' ||
      tagName === 'SELECT' ||
      tagName === 'BUTTON' ||
      isContentEditable
    ) {
      return
    }
    const several = this.getSelectedIds()
    if (e.key === 'Escape' && several.length) {
      e.stopPropagation()
      return this.handleClearSelection()
    }
    if (e.key.toLowerCase() === 'a' && (e.ctrlKey || e.metaKey) && !e.altKey) {
      e.preventDefault()
      return this.setState({
        selectedIds: this.getVisibleTreeData().rows.filter(r => !r.isGroup).map(r => r.item.id)
      })
    }
    if (e.key === 'Enter' && several.length > 1 && this.props.staticList) {
      e.preventDefault()
      return this.handleConnectSelected()
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') this.handleClearSelection()
    this.handleRowKeyDown(e, false)
  }

  // without the ones deleted meanwhile, here or by a sync
  getSelectedIds = () => {
    const { selectedIds } = this.state
    if (!selectedIds.length) return selectedIds
    const { bookmarksMap } = this.props
    return selectedIds.filter(id => bookmarksMap.has(id))
  }

  handleClearSelection = () => {
    if (this.state.selectedIds.length) this.setState({ selectedIds: [] })
  }

  handleConnectSelected = () => {
    const ids = this.getSelectedIds()
    const open = () => {
      this.handleClearSelection()
      window.store.openBookmarks(ids, this.props.panel)
    }
    if (ids.length <= maxOpenUnasked) return open()
    const mod = Modal.confirm({
      title: e('connectManyAsk').replace('{n}', ids.length),
      okText: e('simpleConnect'),
      cancelText: e('cancel'),
      onCancel: () => mod.destroy(),
      onOk: () => {
        mod.destroy()
        open()
      }
    })
  }

  handleMoveSelected = () => {
    const ids = this.getSelectedIds()
    window.store.storeAssign({
      openMoveModal: true,
      moveItem: this.props.bookmarksMap.get(ids[0]),
      moveItemIds: ids,
      moveItemIsGroup: false
    })
  }

  handleDeleteSelected = () => {
    const ids = this.getSelectedIds()
    const mod = Modal.confirm({
      title: e('deleteManyAsk').replace('{n}', ids.length),
      okText: e('del'),
      cancelText: e('cancel'),
      onCancel: () => mod.destroy(),
      onOk: () => {
        mod.destroy()
        const { store } = window
        for (const id of ids) store.onDelItem({ id }, settingMap.bookmarks)
        store.delItems(ids, settingMap.bookmarks)
        this.handleClearSelection()
      }
    })
  }

  selectSeveral = (event, id, isGroup) => {
    const { rows } = this.getVisibleTreeData()
    const ids = new Map(rows.map(r => [r.key, r.isGroup ? '' : r.item.id]))
    const { selectedRowKey } = this.state
    const key = getRowKey(id, isGroup)
    let selected = this.getSelectedIds()
    // the row marked by a plain click is part of it; one that click opened is not
    const marked = ids.get(selectedRowKey)
    if (!selected.length && marked && marked === this.props.activeItemId) {
      selected = [marked]
    }
    this.setState({
      selectedIds: nextSelection({
        keys: [...ids.keys()],
        selected,
        anchor: selectedRowKey,
        key,
        toggle: event.ctrlKey || event.metaKey,
        range: event.shiftKey,
        toId: k => ids.get(k)
      }),
      // shift keeps counting from the same row
      ...(event.shiftKey && ids.has(selectedRowKey) ? {} : { selectedRowKey: key })
    })
  }

  handleRowKeyDown = (e, matchesOnly) => {
    // Typing will filter the tree on change. Don't scan the previous query too.
    if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) return
    const { rows, matchedRowKeys } = this.getVisibleTreeData()
    const rowKeys = matchesOnly ? matchedRowKeys : rows.map(row => row.key)
    if (!rowKeys.length) {
      return
    }

    const { selectedRowKey } = this.state
    const currentIndex = rowKeys.indexOf(selectedRowKey)

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const nextIndex = (currentIndex + 1) % rowKeys.length
      const rowKey = rowKeys[nextIndex]
      this.setState({ selectedRowKey: rowKey })
      this.scrollRowIntoView(rows, rowKey)
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      const nextIndex = currentIndex <= 0 ? rowKeys.length - 1 : currentIndex - 1
      const rowKey = rowKeys[nextIndex]
      this.setState({ selectedRowKey: rowKey })
      this.scrollRowIntoView(rows, rowKey)
      return
    }

    if (e.key === 'Enter') {
      e.preventDefault()
      // nothing selected yet: enter acts on the first row
      const rowKey = currentIndex >= 0
        ? rowKeys[currentIndex]
        : rowKeys[0]
      this.activateRow(
        rows.find(item => item.key === rowKey)
      )
    }
  }

  // enter on a category toggles it, exactly like a click on the row does; enter
  // on a bookmark opens it
  activateRow = row => {
    if (!row) {
      return
    }
    if (row.isGroup) {
      const func = this.props.expandedKeys.includes(row.item.id)
        ? this.onUnExpandKey
        : this.onExpandKey
      func({ id: row.item.id })
      return
    }
    if (row.item.id) {
      // Enter is a deliberate activation, so it opens the bookmark even when
      // doubleClickToOpenBookmark makes a single click only mark the row. The
      // settings bookmarks tab passes no onDoubleClickItem, so there Enter
      // still selects for editing, exactly like a click.
      this.selectBookmarkById(row.item.id, this.props.onDoubleClickItem)
    }
  }

  scrollRowIntoView = (rows, rowKey) => {
    const listWrap = this.listRef.current
    if (!listWrap) {
      return
    }
    const rowIndex = rows.findIndex(row => row.key === rowKey)
    if (rowIndex < 0) {
      return
    }
    const rowTop = rowIndex * treeRowHeight
    const rowBottom = rowTop + treeRowHeight
    const viewportTop = listWrap.scrollTop
    const viewportBottom = viewportTop + listWrap.clientHeight

    if (rowTop < viewportTop) {
      listWrap.scrollTop = rowTop
    } else if (rowBottom > viewportBottom) {
      listWrap.scrollTop = rowBottom - listWrap.clientHeight
    }
  }

  getVisibleTreeData = () => {
    const sort = this.state.sort
    return buildVisibleTreeRows({
      bookmarkGroups: this.props.bookmarkGroups,
      bookmarkGroupTree: this.props.bookmarkGroupTree,
      bookmarksMap: this.props.bookmarksMap,
      expandedKeys: this.props.expandedKeys,
      keyword: this.state.keyword,
      sortTitle: sort?.field === 'title' ? sort.dir : null,
      sortHost: sort?.field === 'host' ? sort.dir : null
    })
  }

  handleCancelNew = () => {
    this.setState({
      showNewBookmarkGroupForm: false,
      bookmarkGroupTitle: '',
      bookmarkGroupColor: '',
      bookmarkGroupIcon: ''
    })
  }

  handleCancelNewSub = () => {
    this.setState({
      bookmarkGroupSubParentId: ''
    })
  }

  handleCancelEdit = () => {
    this.setState({
      categoryId: '',
      categoryTitle: '',
      categoryColor: '',
      categoryIcon: ''
    })
  }

  handleChangeEdit = e => {
    let { value } = e.target
    if (value.length > maxBookmarkGroupTitleLength) {
      value = value.slice(0, maxBookmarkGroupTitleLength)
    }
    this.setState({
      categoryTitle: value
    })
  }

  handleSubmitEdit = () => {
    const {
      categoryTitle,
      categoryColor,
      categoryIcon,
      categoryId
    } = this.state
    if (!categoryTitle) {
      return
    }
    const { bookmarkGroups } = window.store
    const obj = bookmarkGroups.find(
      bg => bg.id === categoryId
    )
    if (!obj) {
      return this.handleCancelEdit()
    }
    obj.title = categoryTitle
    if (categoryColor) {
      obj.color = categoryColor
    }
    // unlike the colour, the icon has to be removable: the picker's default
    // button sets it back to an empty value
    if (categoryIcon) {
      obj.icon = categoryIcon
    } else {
      delete obj.icon
    }
    this.setState({
      categoryId: ''
    })
  }

  onClick = () => {

  }

  openMoveModal = (e, item, isGroup) => {
    e.stopPropagation()
    window.store.storeAssign({
      openMoveModal: true,
      moveItem: item,
      moveItemIds: [],
      moveItemIsGroup: isGroup
    })
  }

  handleChangeBookmarkGroupTitle = e => {
    let { value } = e.target
    if (value.length > maxBookmarkGroupTitleLength) {
      value = value.slice(0, maxBookmarkGroupTitleLength)
    }
    this.setState({
      bookmarkGroupTitle: value
    })
  }

  handleChangeBookmarkGroupColor = color => {
    this.setState({
      bookmarkGroupColor: color
    })
  }

  handleChangeBookmarkGroupIcon = icon => {
    this.setState({
      bookmarkGroupIcon: icon
    })
  }

  handleChangeCategoryColor = color => {
    this.setState({
      categoryColor: color
    })
  }

  handleChangeCategoryIcon = icon => {
    this.setState({
      categoryIcon: icon
    })
  }

  handleNewBookmark = () => {
    this.props.onClickItem(getInitItem([], settingMap.bookmarks))
  }

  handleSubmit = () => {
    if (this.onSubmit) {
      return
    }
    if (this.state.parentId) {
      return this.handleSubmitSub()
    }
    this.onSubmit = true
    this.setState({
      showNewBookmarkGroupForm: false
    }, () => {
      this.onSubmit = false
      const newGroup = {
        id: uid(),
        title: this.state.bookmarkGroupTitle,
        bookmarkIds: []
      }
      if (this.state.bookmarkGroupColor) {
        newGroup.color = this.state.bookmarkGroupColor
      }
      if (this.state.bookmarkGroupIcon) {
        newGroup.icon = this.state.bookmarkGroupIcon
      }
      window.store.addBookmarkGroup(newGroup)
    })
  }

  handleSubmitSub = () => {
    if (this.onSubmit) {
      return
    }
    this.onSubmit = true
    this.parentId = this.state.parentId
    this.setState({
      showNewBookmarkGroupForm: false,
      parentId: ''
    }, this.afterSubmitSub)
  }

  afterSubmitSub = action(() => {
    const id = this.parentId
    this.onSubmit = false
    const { bookmarkGroups } = window.store
    const newCat = {
      id: uid(),
      title: this.state.bookmarkGroupTitle,
      level: 2,
      bookmarkIds: []
    }
    if (this.state.bookmarkGroupColor) {
      newCat.color = this.state.bookmarkGroupColor
    }
    if (this.state.bookmarkGroupIcon) {
      newCat.icon = this.state.bookmarkGroupIcon
    }
    bookmarkGroups.unshift(newCat)
    const cat = bookmarkGroups.find(
      d => d.id === id
    )
    if (!cat) {
      return
    }
    cat.bookmarkGroupIds = [
      ...(cat.bookmarkGroupIds || []),
      newCat.id
    ]
  })

  handleNewBookmarkGroup = () => {
    this.setState({
      showNewBookmarkGroupForm: true,
      bookmarkGroupTitle: '',
      bookmarkGroupColor: getRandomDefaultColor(),
      bookmarkGroupIcon: '',
      parentId: ''
    }, this.scrollTreeToTop)
  }

  del = (item, e) => {
    e.stopPropagation()
    const { store } = window
    if (item.bookmarkIds) {
      return store.delBookmarkGroup(item)
    }
    store.onDelItem(item, this.props.type)
    store.delItem(item, this.props.type)
  }

  closeNewGroupForm = () => {
    this.setState({
      showNewBookmarkGroupForm: false,
      parentId: ''
    })
  }

  onExpand = () => {
    this.closeNewGroupForm()
  }

  onSelect = (
    e
  ) => {
    const id = e.currentTarget.getAttribute('data-item-id')
    const isGroup = e.currentTarget.getAttribute('data-is-group') === 'true'
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      return this.selectSeveral(e, id, isGroup)
    }
    this.handleClearSelection()
    // let the arrow keys carry on from the row that was just clicked
    this.setState({
      selectedRowKey: getRowKey(id, isGroup)
    })
    const { store } = window
    if (isGroup) {
      store.storeAssign({
        currentBookmarkGroupId: id
      })
      const func = this.props.expandedKeys.includes(id)
        ? this.onUnExpandKey
        : this.onExpandKey
      func({ id })
    } else {
      this.selectBookmarkById(id)
    }
  }

  // `act` overrides what a selection does; only the Enter path passes it, so a
  // click keeps whatever meaning the consumer gave onClickItem.
  selectBookmarkById = (id, act) => {
    const { store } = window
    store.storeAssign({
      currentBookmarkGroupId: findBookmarkGroupId(store.bookmarkGroups, id)
    })
    const { bookmarks } = this.props
    const bookmark = bookmarks.find(
      d => d.id === id
    )
    if (bookmark) {
      (act || this.props.onClickItem)(bookmark)
    }
  }

  handleDoubleClick = (e) => {
    // only the static list (the sidebar) passes this, so the bookmark edit page
    // keeps its single click to select behaviour
    const { onDoubleClickItem, bookmarks } = this.props
    if (!onDoubleClickItem || e.shiftKey || e.ctrlKey || e.metaKey) {
      return
    }
    const item = findParentBySel(e.target, '.tree-item')
    // a group toggles on a single click, so a double click would just toggle it
    // twice and land back where it started
    if (!item || item.getAttribute('data-is-group') === 'true') {
      return
    }
    const bookmark = bookmarks.find(
      d => d.id === item.getAttribute('data-item-id')
    )
    if (bookmark) {
      onDoubleClickItem(bookmark)
    }
  }

  renderSearch = () => {
    return (
      <div className='pd1y'>
        <TreeSearch
          onSearch={this.handleChange}
          keyword={this.state.keyword}
          autoFocus={this.props.autoFocus}
          onKeyDown={this.handleKeyDown}
          sort={this.state.sort}
          onSortChange={this.handleSortChange}
        />
      </div>
    )
  }

  editItem = (e, item, isGroup) => {
    e.stopPropagation()
    if (isGroup) {
      this.setState({
        categoryTitle: groupTitle(item),
        categoryColor: item.color || '',
        categoryIcon: item.icon || '',
        categoryId: item.id,
        bookmarkGroupSubParentId: ''
      })
    } else {
      window.store.openBookmarkEdit(item)
    }
  }

  addSubCat = (e, item) => {
    this.setState(old => {
      return {
        showNewBookmarkGroupForm: true,
        parentId: item.id,
        bookmarkGroupTitle: '',
        bookmarkGroupColor: getRandomDefaultColor(),
        bookmarkGroupIcon: ''
      }
    })
    window.store.expandedKeys.push(item.id)
  }

  openAll = (item) => {
    window.store.openAllBookmarkInCategory(item, this.props.panel)
  }

  onDragStart = (e, source) => {
    // The browser protects getData() during dragover, so keep the source
    // available to this tree while it previews the drop.
    this.dragItem = source
    this.dropRules = source.isGroup ? groupDropRules(window.store.bookmarkGroupTree, source.id) : null
    e.dataTransfer.setData(treeDragType, this.dragItem.id)
    e.dataTransfer.effectAllowed = 'move'
  }

  getDrop = (e, target) => {
    if (!this.dragItem || !e.dataTransfer.types.includes(treeDragType)) {
      return null
    }
    // A sync or import may have changed the graph since dragstart.
    if (e.type === 'drop' && this.dragItem.isGroup) {
      this.dropRules = groupDropRules(window.store.bookmarkGroupTree, this.dragItem.id)
    }
    const { top, height } = e.currentTarget.getBoundingClientRect()
    return resolveTreeDrop(
      this.dragItem,
      target,
      (e.clientY - top) / height,
      defaultBookmarkGroupId,
      this.dropRules
    )
  }

  clearDropIndicator = () => {
    this.dropTarget?.classList.remove('dnd-before', 'dnd-after', 'dnd-inside')
    this.dropTarget = null
  }

  onDragOver = (e, target) => {
    const drop = this.getDrop(e, target)
    this.clearDropIndicator()
    if (!this.dragItem) return
    e.preventDefault()
    e.dataTransfer.dropEffect = drop ? 'move' : 'none'
    if (!drop) return
    this.dropTarget = e.currentTarget
    this.dropTarget.classList.add('dnd-' + drop.position)
  }

  onDragEnter = this.onDragOver

  onDragLeave = e => {
    if (this.dropTarget === e.currentTarget && !e.currentTarget.contains(e.relatedTarget)) {
      this.clearDropIndicator()
    }
  }

  handleDragEnd = () => {
    this.clearDropIndicator()
    this.dragItem = null
    this.dropRules = null
  }

  onDrop = action((e, target) => {
    e.preventDefault()
    const drop = this.getDrop(e, target)
    this.handleDragEnd()
    if (!drop || !applyTreeDrop(window.store.bookmarkGroups, drop)) return
    // dragging one of the chosen bookmarks brings the others along
    const { id } = drop.source
    const several = this.getSelectedIds()
    if (!drop.source.isGroup && several.length > 1 && several.includes(id)) {
      const { bookmarkGroups } = window.store
      moveToGroup(bookmarkGroups, several.filter(d => d !== id), findBookmarkGroupId(bookmarkGroups, id), id)
    }
    // A manual bookmark order takes precedence over the toolbar sort.
    if (!drop.source.isGroup) this.handleSortChange(null)
  })

  duplicateItem = (e, item) => {
    e.stopPropagation()
    const { addItem } = window.store
    const { bookmarkGroups } = this.props

    const newbookmark = copy(item)
    newbookmark.id = uid()
    const bookmarkWithSameTitle = this.findBookmarkByTitle(this.props.bookmarks, item)
    let deplicateIndex
    if (bookmarkWithSameTitle.length === 1) {
      deplicateIndex = 1
    } else {
      deplicateIndex = bookmarkWithSameTitle.length
    }
    newbookmark.title = item.title + '(' + deplicateIndex + ')'
    const categoryId = findBookmarkGroupId(bookmarkGroups, item.id)
    window.store.storeAssign({
      currentBookmarkGroupId: categoryId
    })
    // add bookmark to store
    addItem(newbookmark, settingMap.bookmarks)
    // update bookmark groups
    this.updateBookmarkGroups(
      newbookmark,
      categoryId
    )
    this.props.onClickItem(newbookmark)
  }

  updateBookmarkGroups = (bookmark, categoryId) => {
    const {
      bookmarkGroups
    } = window.store
    let index = bookmarkGroups.findIndex(
      bg => bg.id === categoryId
    )
    if (index < 0) {
      index = bookmarkGroups.findIndex(
        bg => bg.id === defaultBookmarkGroupId
      )
    }
    const bid = bookmark.id
    const bg = bookmarkGroups[index]
    if (!bg.bookmarkIds.includes(bid)) {
      bg.bookmarkIds.unshift(bid)
    }
    bg.bookmarkIds = uniq(bg.bookmarkIds)
    bookmarkGroups.forEach((bg, i) => {
      if (i === index) {
        return
      }
      bg.bookmarkIds = bg.bookmarkIds.filter(
        g => g !== bid
      )
    })
  }

  findBookmarkByTitle = (bookmarks, oldBookmark) => {
    return filter(bookmarks, bookmark => {
      return (bookmark.title || '').includes(oldBookmark.title) && bookmark.host === oldBookmark.host && bookmark.port === oldBookmark.port
    })
  }

  renderVirtualRow = (row, editor, selectedIds) => {
    const { keyword } = this.state
    const { expandedKeys } = this.props
    return (
      <TreeListRow
        row={row}
        keyword={keyword}
        expanded={Boolean(keyword) || expandedKeys.includes(row.item.id)}
        activeItemId={selectedIds.size ? '' : this.props.activeItemId}
        chosen={!row.isGroup && selectedIds.has(row.item.id)}
        currentItemId={this.props.currentItemId}
        openState={this.props.openStates?.[row.item.id]}
        hideIP={window.store._config.hideIP}
        selectedRowKey={this.state.selectedRowKey}
        staticList={this.props.staticList}
        leftSidePanelWidth={this.props.leftSidePanelWidth}
        {...pick(
          this,
          [
            'del',
            'openAll',
            'openMoveModal',
            'editItem',
            'addSubCat',
            'onSelect',
            'duplicateItem',
            'onDragStart',
            'onDrop',
            'onDragEnter',
            'onDragLeave',
            'onDragOver'
          ]
        )}
        handleExpand={this.onExpandKey}
        handleUnExpand={this.onUnExpandKey}
        isHidden={editor?.hideRowKey === row.key}
      />
    )
  }

  getEditorOverlayState = (rows) => {
    const {
      categoryColor,
      categoryIcon,
      categoryId,
      categoryTitle,
      bookmarkGroupColor,
      bookmarkGroupIcon,
      bookmarkGroupTitle,
      parentId,
      showNewBookmarkGroupForm
    } = this.state

    if (categoryId) {
      const rowIndex = rows.findIndex(row => row.isGroup && row.item.id === categoryId)
      if (rowIndex < 0) {
        return null
      }
      const row = rows[rowIndex]
      return {
        top: rowIndex * treeRowHeight,
        // same capped offset as the row it edits (tree-list-layout.js)
        left: treeGroupPaddingPx(row.depth),
        title: categoryTitle,
        color: categoryColor,
        icon: categoryIcon,
        handleTitleChange: this.handleChangeEdit,
        handleColorChange: this.handleChangeCategoryColor,
        handleIconChange: this.handleChangeCategoryIcon,
        handleSubmit: this.handleSubmitEdit,
        handleCancel: this.handleCancelEdit,
        selectall: true,
        hideRowKey: row.key
      }
    }

    if (!showNewBookmarkGroupForm) {
      return null
    }

    if (!parentId) {
      return {
        top: 0,
        left: 0,
        title: bookmarkGroupTitle,
        color: bookmarkGroupColor,
        icon: bookmarkGroupIcon,
        handleTitleChange: this.handleChangeBookmarkGroupTitle,
        handleColorChange: this.handleChangeBookmarkGroupColor,
        handleIconChange: this.handleChangeBookmarkGroupIcon,
        handleSubmit: this.handleSubmit,
        handleCancel: this.handleCancelNew,
        insertionGap: {
          index: 0,
          height: treeEditorRowHeight
        }
      }
    }

    const parentIndex = rows.findIndex(row => row.isGroup && row.item.id === parentId)
    if (parentIndex < 0) {
      return null
    }
    const parentRow = rows[parentIndex]
    return {
      top: (parentIndex + 1) * treeRowHeight,
      left: treeIndentPx(parentRow.depth),
      title: bookmarkGroupTitle,
      color: bookmarkGroupColor,
      icon: bookmarkGroupIcon,
      handleTitleChange: this.handleChangeBookmarkGroupTitle,
      handleColorChange: this.handleChangeBookmarkGroupColor,
      handleIconChange: this.handleChangeBookmarkGroupIcon,
      handleSubmit: this.handleSubmit,
      handleCancel: this.handleCancelNew,
      insertionGap: {
        index: parentIndex + 1,
        height: treeEditorRowHeight
      }
    }
  }

  renderVirtualTreeContent = (rows, editor) => {
    const selectedIds = new Set(this.getSelectedIds())
    return (
      <VirtualTreeList
        items={rows}
        rowHeight={treeRowHeight}
        containerRef={this.listRef}
        insertionGap={editor?.insertionGap}
        renderItem={row => this.renderVirtualRow(row, editor, selectedIds)}
      />
    )
  }

  renderEditorOverlay = (editor) => {
    return <TreeListEditorOverlay editor={editor} />
  }

  handleExport = () => {
    document.querySelector('.download-bookmark-icon')?.click()
  }

  handleSshConfigs = () => {
    window.store.showSshConfigModal = true
  }

  renderNewButtons = () => {
    return (
      <NewButtonsGroup
        onNewBookmark={this.handleNewBookmark}
        onNewBookmarkGroup={this.handleNewBookmarkGroup}
        onExport={this.handleExport}
        onSshConfigs={this.handleSshConfigs}
        bookmarkGroups={this.props.bookmarkGroups}
        bookmarks={this.props.bookmarks}
      />
    )
  }

  render () {
    const { ready } = this.state
    if (!ready || this.props.initLoadingData) {
      return (
        <div className='pd3 aligncenter'>
          <LoadingOutlined />
        </div>
      )
    }
    const {
      type,
      staticList,
      listStyle = {}
    } = this.props
    const { rows } = this.getVisibleTreeData()
    const editor = this.getEditorOverlayState(rows)
    const count = this.getSelectedIds().length
    return (
      <div className={`tree-list item-type-${type}${count > 1 ? ' has-selection' : ''}`}>
        <div className='tree-list-header'>
          {
            staticList
              ? null
              : this.renderNewButtons()
          }
          {
            this.props.hideSearch ? null : this.renderSearch()
          }
        </div>
        <div
          className='item-list-wrap'
          style={listStyle}
          ref={this.listRef}
          tabIndex={0}
          onKeyDown={this.handleListKeyDown}
          onDragEnd={this.handleDragEnd}
          onDoubleClick={this.handleDoubleClick}
        >
          {this.renderVirtualTreeContent(rows, editor)}
          {this.renderEditorOverlay(editor)}
        </div>
        {count > 1 && (
          <TreeListSelectionBar
            count={count}
            onConnect={staticList ? this.handleConnectSelected : undefined}
            onMove={this.handleMoveSelected}
            onDelete={this.handleDeleteSelected}
            onClear={this.handleClearSelection}
          />
        )}
      </div>
    )
  }
}
