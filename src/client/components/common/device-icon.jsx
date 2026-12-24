/**
 * Line icon of a kind of device, in the colour of the text around it
 */

import { deviceKind } from '../../common/device-kind.js'

const screen = <rect x='3' y='4' width='18' height='16' rx='2' />
const globe = <><circle cx='12' cy='12' r='9' /><path d='M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18' /></>

const shapes = {
  switch: <><rect x='2' y='7' width='20' height='10' rx='2' /><path d='M6 11v2M10 11v2M14 11v2M18 11v2' /></>,
  router: <><circle cx='12' cy='12' r='9' /><path d='M12 7v10M7 12h10M10 9l2-2 2 2M10 15l2 2 2-2' /></>,
  firewall: <path d='M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z' />,
  wifi: <path d='M3 10c5-5 13-5 18 0M6.5 13.5c3-3 8-3 11 0M10 17c1-1 3-1 4 0M12 20v.1' />,
  server: <>{screen}<path d='M7 9l3 3-3 3M13 15h4' /></>,
  storage: <><ellipse cx='12' cy='6' rx='8' ry='3' /><path d='M4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0' /></>,
  windows: <path d='M4 5l7-1v7H4zM13 4l7-1v8h-7zM4 13h7v7l-7-1zM13 13h7v8l-7-1z' />,
  desktop: <path d='M3 4h18v12H3zM8 20h8M12 16v4' />,
  web: globe,
  serial: <><path d='M3 7h18l-3 10H6z' /><path d='M8 11v.1M12 11v.1M16 11v.1M10 14v.1M14 14v.1' /></>,
  files: <path d='M3 6h6l2 2h10v11H3z' />
}

export default function DeviceIcon ({ item, kind = deviceKind(item), color }) {
  return (
    <svg className='device-icon' data-kind={kind} viewBox='0 0 24 24' aria-hidden='true' style={color ? { color } : undefined}>
      {shapes[kind]}
    </svg>
  )
}
