/**
 * What can be done with the bookmarks chosen with ctrl or shift
 */

import { Button } from 'antd'
import { CloseOutlined, DeleteOutlined, FolderOutlined, LinkOutlined } from '@ant-design/icons'

const e = window.translate

export default function TreeListSelectionBar ({ count, onConnect, onMove, onDelete, onClear }) {
  const button = (label, icon, onClick, extra) => (
    <Button size='small' type='text' icon={icon} title={label} aria-label={label} onClick={onClick} {...extra} />
  )
  return (
    <div className='tree-selection-bar' role='toolbar'>
      <span className='tree-selection-count elli'>{e('selectedCount').replace('{n}', count)}</span>
      {onConnect && button(e('simpleConnect'), <LinkOutlined />, onConnect)}
      {button(e('simpleMove'), <FolderOutlined />, onMove)}
      {button(e('del'), <DeleteOutlined />, onDelete, { danger: true })}
      {button(e('cancel'), <CloseOutlined />, onClear)}
    </div>
  )
}
