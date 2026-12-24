import SimpleBar from './simple-bar'
import SimplePanel from './simple-panel'
import { auto } from 'manate/react'
import SimpleHome from './simple-home'
import './simple.styl'

export default auto(function SimpleUi ({ store }) {
  const home = store.configLoaded && (store.simpleHome || !store.tabs.length)
  return (
    <>
      <SimpleBar store={store} />
      <SimplePanel store={store} />
      {home && <SimpleHome store={store} />}
    </>
  )
})
