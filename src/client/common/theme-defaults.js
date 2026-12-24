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
      text=#3a3a3a
      text-light=#111
      text-dark=#5c5c5c
      text-disabled=#8a8a8a
      primary=#08c
      info=#FFD166
      success=#06D6A0
      error=#EF476F
      warn=#E55934
    `)
}

const defaultThemeLightTerminal = () => {
  return {
    foreground: '#333333',
    background: '#ededed',
    cursor: '#333333',
    cursorAccent: '#ededed',
    selectionBackground: 'rgba(0, 120, 200, 0.28)',
    black: '#1f1f1f',
    red: '#c0262d',
    green: '#11713f',
    yellow: '#855600',
    blue: '#1560a8',
    magenta: '#9a2a9a',
    cyan: '#0b6875',
    white: '#5c5c5c',
    brightBlack: '#666666',
    brightRed: '#cc1f2f',
    brightGreen: '#0f7540',
    brightYellow: '#8a5a00',
    brightBlue: '#0b63c5',
    brightMagenta: '#a826a8',
    brightCyan: '#0a6c7c',
    brightWhite: '#444444'
  }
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
