import { createRoot } from 'react-dom/client'
import 'antd/dist/reset.css'
import '@fontsource/maple-mono/index.css'
import '../css/fonts/moba-font.css'
import Main from '../components/main/index.jsx'

// ready for a terminal that changes to one of them
;['MobaFont', 'Maple Mono'].forEach(name => document.fonts.load('16px ' + name).catch(() => {}))

const rootElement = createRoot(document.getElementById('container'))
rootElement.render(
  <Main />
)
