/**
 * database default should init
 */

function parsor (themeTxt) {
  return themeTxt.split('\n').reduce((prev, line) => {
    let [key = '', value = ''] = line.split('=')
    key = key.trim()
    value = value.trim()
    if (!key || !value) {
      return prev
    }
    prev[key] = value
    return prev
  }, {})
}

const defaultThemeDark = () => {
  return parsor(`
main-dark=#050608
main-light=#23282e
text=#e0e4e7
text-light=#fff
text-dark=#8f99a1
text-disabled=#777
primary=#08c
info=#FFD166
success=#06D6A0
error=#EF476F
warn=#E55934
main=#0b0d10
  `)
}
const defaultThemeLightFunc = () => {
  return parsor(`
      main=#ededed
      main-dark=#cccccc
      main-light=#fefefe
      text=#555
      text-light=#777
      text-dark=#444
      text-disabled=#888
      primary=#08c
      info=#FFD166
      success=#06D6A0
      error=#EF476F
      warn=#E55934
    `)
}

const defaultThemeLightTerminal = () => {
  return parsor(`
background=#121214
foreground=#af9a91
cursor=#af9a91
selectionBackground=#575256
cursorAccent=#121214
black=#572100
red=#ba3934
green=#91773f
yellow=#b55600
blue=#5f63b4
magenta=#a17c7b
cyan=#8faea9
white=#af9a91
brightBlack=#4e4b61
brightRed=#d9443f
brightGreen=#d6b04e
brightYellow=#f66813
brightBlue=#8086ef
brightMagenta=#e2c2bb
brightCyan=#a4dce7
brightWhite=#d2c7a9
    `
  )
}

// background is the main color of the interface, see resolve-theme.js
const defaultThemeDarkTerminal = () => {
  return {
    foreground: '#cccccc',
    background: '#0b0d10',
    cursor: '#b4b4c0',
    cursorAccent: '#0b0d10',
    selectionBackground: 'rgba(200, 200, 200, 0.45)',
    black: '#2b3036',
    red: '#ff6060',
    green: '#1fc47d',
    yellow: '#dedc12',
    blue: '#1bbae9',
    magenta: '#ff7dff',
    cyan: '#8eddf4',
    white: '#cccccc',
    brightBlack: '#808890',
    brightRed: '#ff8a8a',
    brightGreen: '#5df0a8',
    brightYellow: '#f5f36b',
    brightBlue: '#6fd3f5',
    brightMagenta: '#ffa8ff',
    brightCyan: '#baeefc',
    brightWhite: '#ffffff'
  }
}

export const defaultThemeId = 'default'
export const defaultThemeLightId = 'defaultLight'
export const defaultThemeBlackId = 'defaultBlack'

export function defaultTheme () {
  return {
    id: defaultThemeId,
    name: 'default',
    themeConfig: defaultThemeDarkTerminal(),
    uiThemeConfig: defaultThemeDark()
  }
}

export function defaultThemeLight () {
  return {
    id: defaultThemeLightId,
    name: 'default light',
    themeConfig: defaultThemeLightTerminal(),
    uiThemeConfig: defaultThemeLightFunc()
  }
}

export function defaultThemeBlack () {
  const { themeConfig, uiThemeConfig } = defaultTheme()
  return {
    id: defaultThemeBlackId,
    name: 'default black',
    themeConfig: { ...themeConfig, background: '#000000', cursorAccent: '#000000' },
    uiThemeConfig: { ...uiThemeConfig, main: '#000000', 'main-dark': '#000000' }
  }
}
