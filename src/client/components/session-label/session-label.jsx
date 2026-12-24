/**
 * A session in a list: icon of its type, name, and address on the right.
 */

import {
  CodeOutlined,
  DesktopOutlined,
  FolderOutlined,
  GlobalOutlined,
  UsbOutlined
} from '@ant-design/icons'
import DeviceIcon from '../common/device-icon'
import ItemIcon from '../common/item-icon'
import highlight from '../common/highlight'
import { getSessionLabel } from '../../common/session-label.js'
import { terminalLocalType } from '../../common/constants'
import './session-label.styl'

const e = window.translate

const typeIcons = {
  web: GlobalOutlined,
  rdp: DesktopOutlined,
  vnc: DesktopOutlined,
  spice: DesktopOutlined,
  ftp: FolderOutlined,
  serial: UsbOutlined
}

export default function SessionLabel ({ item, keyword, hideIP }) {
  const { name, address } = getSessionLabel(item, hideIP)
  const TypeIcon = typeIcons[item.type] || CodeOutlined
  const style = item.color ? { color: item.color } : undefined
  const typeIcon = window.store.isSimpleUi
    ? <DeviceIcon item={item} color={item.color} />
    : <TypeIcon style={style} />
  return (
    <>
      <span className='session-label-icon'>
        <ItemIcon
          icon={item.icon}
          color={item.color}
          size={14}
          fallback={typeIcon}
        />
      </span>
      <span className='session-label-name elli'>
        {highlight(name || e(terminalLocalType), keyword)}
      </span>
      {address && (
        <span className='session-label-address elli'>{highlight(address, keyword)}</span>
      )}
    </>
  )
}
