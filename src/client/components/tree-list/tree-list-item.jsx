/**
 * tree list for bookmarks
 */

import { memo } from 'react'
import classnames from 'classnames'
import SessionLabel from '../session-label/session-label'
import ItemIcon from '../common/item-icon'
import { groupTitle } from '../../common/group-title.js'
import uid from '../../common/uid'
import { parseSearchKeywords } from '../../common/search-keywords.js'

function areEqual (prevProps, nextProps) {
  const prevSelected = prevProps.selectedItemId === prevProps.item.id
  const nextSelected = nextProps.selectedItemId === nextProps.item.id
  const prevRowSelected = Boolean(prevProps.rowSelected)
  const nextRowSelected = Boolean(nextProps.rowSelected)

  return prevProps.isGroup === nextProps.isGroup &&
    prevProps.ownerId === nextProps.ownerId &&
    prevProps.parentId === nextProps.parentId &&
    prevProps.staticList === nextProps.staticList &&
    prevProps.keyword === nextProps.keyword &&
    prevProps.indentCapped === nextProps.indentCapped &&
    prevSelected === nextSelected &&
    prevRowSelected === nextRowSelected &&
    prevProps.chosen === nextProps.chosen &&
    prevProps.item.id === nextProps.item.id &&
    prevProps.itemLevel === nextProps.itemLevel &&
    prevProps.itemColor === nextProps.itemColor &&
    prevProps.itemIcon === nextProps.itemIcon &&
    prevProps.itemKind === nextProps.itemKind &&
    prevProps.itemDescription === nextProps.itemDescription &&
    prevProps.itemLabel === nextProps.itemLabel &&
    prevProps.itemPath === nextProps.itemPath &&
    prevProps.itemMeta === nextProps.itemMeta &&
    prevProps.hideIP === nextProps.hideIP
}

function TreeListItem (props) {
  const onSelect = (e) => {
    props.onSelect(e)
  }

  // Keep imported IDs typed and intact. The DOM path is only a display
  // attribute and can contain '#' within an ID.
  const dragItem = { id: props.item.id, ownerId: props.ownerId, isGroup: props.isGroup }

  const onDragOver = e => {
    props.onDragOver(e, dragItem)
  }

  const onDragStart = e => {
    props.onDragStart(e, dragItem)
  }

  const onDragEnter = e => {
    props.onDragEnter(e, dragItem)
  }

  const onDragLeave = e => {
    props.onDragLeave(e)
  }

  const onDrop = e => {
    props.onDrop(e, dragItem)
  }

  const {
    item,
    isGroup,
    selectedItemId
  } = props
  const cls = classnames(
    {
      selected: props.chosen || selectedItemId === item.id,
      chosen: props.chosen,
      // the keyboard cursor: the row the arrow keys are on, enter acts on it
      'kb-selected': props.rowSelected
    },
    'tree-item',
    {
      'is-category': isGroup,
      level2: item.level === 2
    }
  )
  const colorTag = isGroup && item.color
    ? (
      <span
        className='category-color-tag'
        style={{
          backgroundColor: item.color
        }}
      />
      )
    : null
  // a group shows its icon when it has one, and its colour square otherwise;
  // bookmarks go through SessionLabel
  const groupTag = isGroup && (item.icon || item.color)
    ? (
      <ItemIcon
        icon={item.icon}
        color={item.color}
        size={12}
        fallback={colorTag}
      />
      )
    : null
  const title = isGroup
    ? groupTitle(item)
    : props.itemLabel
  // the ancestor path first: with the indent capped, the row's own position in
  // the tree is no longer readable from the left edge alone
  const pathPrefix = props.itemPath ? props.itemPath + ' / ' : ''
  const titleAll = pathPrefix + title + (item.description ? ' - ' + item.description : '')
  // depth marker for rows the indent cap has stopped moving right, otherwise a
  // depth-6 row and a depth-9 row look like siblings. A single narrow glyph: it
  // sits in the text line of a panel that is already short of width.
  const depthMark = props.indentCapped
    ? <span className='tree-item-depth-mark'>›</span>
    : null
  const propsAll = {
    className: cls,
    title: titleAll,
    draggable: true,
    'data-touch-drag': 'bookmark',
    'aria-selected': isGroup ? undefined : Boolean(props.chosen || selectedItemId === item.id),
    'data-item-id': item.id,
    'data-parent-id': props.parentId,
    'data-is-group': isGroup ? 'true' : 'false',
    onDragOver,
    onDragStart,
    onDragEnter,
    onDragLeave,
    onDrop
  }
  const titleProps = {
    className: 'tree-item-title',
    onClick: onSelect,
    'data-item-id': item.id,
    'data-is-group': isGroup ? 'true' : 'false',
    'data-parent-id': props.parentId
  }
  const key = item.id || uid()
  return (
    <div
      {...propsAll}
      key={key}
    >
      <div
        {...titleProps}
      >
        {depthMark}
        {isGroup
          ? (
            <>
              {groupTag}
              <span className='elli'>{groupTitle(item) || 'no title'}</span>
              {props.itemMeta && (
                <span className={classnames('tree-item-meta', { 'is-production': item.production })}>
                  {props.itemMeta}
                </span>
              )}
            </>
            )
          : (
            <SessionLabel
              item={item}
              hideIP={props.hideIP}
              keyword={parseSearchKeywords(props.keyword).include}
            />
            )}
      </div>
    </div>
  )
}

export default memo(TreeListItem, areEqual)
