import classNames from 'classnames'

/**
 * An icon of the far-left bar with its name below. The whole cell is the
 * button, not only the icon.
 */
export default function SideIcon (props) {
  const {
    show,
    className,
    title = '',
    label = title,
    active,
    children,
    onClick,
    ...rest
  } = props
  if (show === false) {
    return null
  }
  const cls = classNames(className, 'control-icon-wrap', {
    active
  })
  const onKeyDown = event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      event.currentTarget.click()
    }
  }
  return (
    <div
      {...rest}
      className={cls}
      title={title}
      role='button'
      tabIndex={0}
      aria-label={title}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {children}
      <span className='control-icon-label'>{label}</span>
    </div>
  )
}
