/**
 * New session and edit server of the Simple interface: the same form of the
 * settings in a small window, with the usual fields first
 */

import { auto } from 'manate/react'
import Modal from '../common/modal'
import BookmarkForm from '../bookmark-form'
import { newBookmarkIdPrefix, settingMap } from '../../common/constants'

const e = window.translate

export default auto(function SimpleForm ({ store }) {
  const { settingItem, handleCloseSimpleForm: close } = store
  const isNew = (settingItem.id || '').startsWith(newBookmarkIdPrefix)
  return (
    <Modal
      open
      className='simple-form'
      title={e(isNew ? 'simpleNewSession' : 'simpleEditServer')}
      width={600}
      maskClosable={false}
      onCancel={store.handleCloseSimpleForm}
    >
      <BookmarkForm
        key={settingItem.id}
        simple
        store={store}
        type={settingMap.bookmarks}
        formData={settingItem}
        hide={close}
        onSaved={store.handleCloseSimpleForm}
        config={store.config}
        currentBookmarkGroupId={store.currentBookmarkGroupId}
        bookmarkGroups={store.bookmarkGroups}
        bookmarks={store.bookmarks}
        widgetInstancesLength={store.widgetInstances.length}
        serials={store.serials}
        loaddingSerials={store.loaddingSerials}
      />
    </Modal>
  )
})
