import SimpleBar from './simple-bar'
import SimplePanel from './simple-panel'
import './simple.styl'

export default function SimpleUi ({ store }) {
  return (
    <>
      <SimpleBar store={store} />
      <SimplePanel store={store} />
    </>
  )
}
