/**
 * Top bar of the Simple interface
 */

import { useEffect } from 'react'
import { auto } from 'manate/react'
import { Dropdown, Input } from 'antd'
import {
  ApartmentOutlined,
  BgColorsOutlined,
  BulbOutlined,
  CloudSyncOutlined,
  CodeOutlined,
  ColumnHeightOutlined,
  DesktopOutlined,
  DownOutlined,
  HighlightOutlined,
  HistoryOutlined,
  HomeOutlined,
  InfoCircleOutlined,
  LayoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PlusOutlined,
  SearchOutlined,
  SettingOutlined,
  SplitCellsOutlined,
  ToolOutlined,
  AppstoreOutlined,
  UpCircleOutlined
} from '@ant-design/icons'
import classnames from 'classnames'
import LayoutMenu from '../tabs/layout-menu'
import WindowControl from '../tabs/window-control'
import AppDrag from '../tabs/app-drag'
import TransferList from '../sidebar/transfer-list'
import createName from '../../common/create-title'
import { getWindowControlsOverlayWidth, isMac } from '../../common/constants'
import { refsStatic } from '../common/ref'
import { getShortcutValue, shortcutDefinitions } from '../shortcuts/shortcut-utils.js'

const e = window.translate
const recentCount = 10

export default auto(function SimpleBar ({ store }) {
  const {
    tabs, bookmarkGroups, simpleBroadcast, simplePanelOpen, simpleQuery,
    layout, upgradeInfo, config
  } = store
  // which terminals are open, and which folders are production
  const openKey = tabs.map(t => t.id).join() + '|' +
    bookmarkGroups.filter(g => g.production).map(g => g.id).join()
  useEffect(() => {
    // after the effects: `auto` misses what is written during them
    queueMicrotask(() => store.syncSimpleBroadcast())
  }, [openKey, simpleBroadcast])

  function newItems () {
    const types = [
      ['ssh', 'SSH'], ['rdp', 'RDP (Windows)'], ['vnc', 'VNC'],
      ['telnet', 'Telnet'], ['serial', e('serial')], ['ftp', 'FTP'], ['web', 'Web']
    ].filter(([type]) => !window.et.supportSessionTypes || window.et.supportSessionTypes.includes(type))
    const items = types.map(([type, label]) => ({
      key: type,
      label,
      icon: type === 'rdp' || type === 'vnc' ? <DesktopOutlined /> : <CodeOutlined />,
      onClick: () => store.newBookmarkOfType(type)
    }))
    if (store.hasNodePty) {
      items.push({ type: 'divider' }, {
        key: 'terminal-local',
        label: e('simpleLocalTerminal'),
        icon: <CodeOutlined />,
        onClick: () => store.addTab()
      })
    }
    return items
  }

  function menuItems () {
    const history = config.disableConnectionHistory ? [] : store.history.slice(0, recentCount)
    return [
      { key: 'settings', label: e('settings'), icon: <SettingOutlined />, onClick: store.openSetting },
      { key: 'themes', label: e('uiThemes'), icon: <BgColorsOutlined />, onClick: store.openTerminalThemes },
      { key: 'sync', label: e('simpleSync'), icon: <CloudSyncOutlined />, onClick: store.openSettingSync },
      { key: 'widgets', label: e('widgets'), icon: <AppstoreOutlined />, onClick: store.openWidgetsModal },
      { type: 'divider' },
      history.length > 0 && {
        key: 'history',
        label: e('history'),
        icon: <HistoryOutlined />,
        children: history.map(item => ({
          key: 'history-' + item.id,
          label: createName(item.tab),
          onClick: () => store.onSelectHistory(item.tab)
        }))
      },
      {
        key: 'tools',
        label: e(config.simpleShowTools ? 'simpleHideTools' : 'simpleShowTools'),
        icon: <ToolOutlined />,
        onClick: () => store.setConfig({ simpleShowTools: !config.simpleShowTools })
      },
      {
        key: 'background',
        label: e('simpleBackground'),
        icon: <BulbOutlined />,
        children: store.getSimpleThemes().map(({ id, name }) => ({
          key: 'background-' + id,
          label: name,
          className: config.theme === id ? 'simple-chosen' : '',
          onClick: () => store.setTheme(id)
        }))
      },
      {
        key: 'colors',
        label: e(config.simpleOutputColors === false ? 'simpleColorsOn' : 'simpleColorsOff'),
        icon: <HighlightOutlined />,
        onClick: () => store.setConfig({ simpleOutputColors: store.config.simpleOutputColors === false })
      },
      {
        key: 'big-bar',
        label: e(config.simpleBigBar ? 'simpleSmallBar' : 'simpleBigBar'),
        icon: <ColumnHeightOutlined />,
        onClick: () => { store.setConfig({ simpleBigBar: !store.config.simpleBigBar }); store.triggerResize() }
      },
      {
        key: 'classic',
        label: e('simpleBackToClassic'),
        icon: <LayoutOutlined />,
        onClick: () => store.setUiMode('classic')
      },
      { type: 'divider' },
      { key: 'update', label: e('checkForUpdate'), icon: <UpCircleOutlined />, onClick: () => store.onCheckUpdate() },
      { key: 'about', label: e('about'), icon: <InfoCircleOutlined />, onClick: () => store.openAbout() }
    ].filter(Boolean)
  }

  function handleSearchKey (event) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      store.setSimpleQuery('')
      event.currentTarget.blur()
      return
    }
    refsStatic.get('simple-servers')?.handleSearchKey(event)
  }

  function renderUpgrade () {
    const { checkingRemoteVersion, showUpgradeModal, shouldUpgrade, upgradePercent } = upgradeInfo
    if (checkingRemoteVersion || showUpgradeModal || !shouldUpgrade) return null
    return (
      <button
        type='button' className='simple-btn simple-upgrade'
        title={`${e('upgrading')} ${upgradePercent || 0}%`}
        aria-label={e('upgrading')}
        onClick={() => { store.upgradeInfo.showUpgradeModal = true }}
      >
        <UpCircleOutlined />
      </button>
    )
  }

  const searchShortcut = getShortcutValue(
    shortcutDefinitions.find(d => d.name === 'app_quickOpen'), config.shortcuts
  )
  const split = layout !== 'c1'
  const panelTitle = e(simplePanelOpen ? 'simpleHidePanel' : 'simpleShowPanel')
  const style = { height: store.topBarHeight }
  if (store.isWindowControlsOverlay) {
    style.paddingRight = getWindowControlsOverlayWidth()
  }
  if (isMac && !store.isSystemTitleBar) {
    style.paddingLeft = window.et.isWebApp ? 42 : 78
  }
  const bar = (
    <div className={classnames('simple-bar', { big: config.simpleBigBar })} style={style}>
      <button
        type='button' className='simple-btn simple-panel-toggle'
        title={panelTitle} aria-label={panelTitle} aria-expanded={simplePanelOpen}
        onClick={() => store.setSimplePanelOpen(!simplePanelOpen)}
      >
        {simplePanelOpen ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
      </button>
      <button
        type='button' className='simple-btn simple-home-button' aria-pressed={store.simpleHome}
        title={e('simpleHome')} aria-label={e('simpleHome')}
        onClick={() => store.setSimpleHome(!store.simpleHome)}
      >
        <HomeOutlined /> <span className='simple-label'>{e('simpleHome')}</span>
      </button>
      <Dropdown menu={{ items: newItems() }} trigger={['click']}>
        <button type='button' className='simple-btn simple-new' aria-label={e('simpleNewSession')}>
          <PlusOutlined /> <span className='simple-label'>{e('simpleNewSession')}</span>
        </button>
      </Dropdown>
      <Input
        className='simple-search'
        prefix={<SearchOutlined />}
        placeholder={e('simpleSearch')}
        aria-label={e('simpleSearch')}
        title={searchShortcut}
        value={simpleQuery}
        allowClear
        onChange={event => store.setSimpleQuery(event.target.value)}
        onKeyDown={handleSearchKey}
      />
      <span className='simple-gap app-drag' />
      {renderUpgrade()}
      <TransferList />
      <button
        type='button' className='simple-btn simple-split' aria-pressed={split}
        title={e('simpleSplit')} aria-label={e('simpleSplit')}
        onClick={() => store.toggleSimpleSplit()}
      >
        <SplitCellsOutlined /> <span className='simple-label'>{e('simpleSplit')}</span>
      </button>
      <LayoutMenu key={layout} layout={layout} icon={<DownOutlined />} />
      <button
        type='button' className='simple-btn simple-broadcast' aria-pressed={simpleBroadcast}
        title={e('simpleBroadcastTip')} aria-label={e('simpleBroadcast')}
        onClick={() => store.toggleSimpleBroadcast()}
      >
        <ApartmentOutlined /> <span className='simple-label'>{e('simpleBroadcast')}</span>
      </button>
      <Dropdown menu={{ items: menuItems() }} trigger={['click']} placement='bottomRight'>
        <button type='button' className='simple-btn simple-menu' title={e('menu')} aria-label={e('menu')}>
          <SettingOutlined /> <span className='simple-label'>{e('simpleMenu')}</span>
        </button>
      </Dropdown>
      <WindowControl store={store} />
    </div>
  )
  return (
    <div className={classnames('simple-top', { 'can-drag': !window.et.isWebApp && !store.hasNativeTitleStrip })}>
      {window.et.isWebApp || store.hasNativeTitleStrip ? bar : <AppDrag>{bar}</AppDrag>}
    </div>
  )
})
