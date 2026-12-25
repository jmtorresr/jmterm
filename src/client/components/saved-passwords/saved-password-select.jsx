/**
 * Picks a saved password in the session form
 */

import { useState } from 'react'
import { auto } from 'manate/react'
import { Button, Select } from 'antd'
import { KeyOutlined } from '@ant-design/icons'

const e = window.translate

export default auto(function SavedPasswordSelect ({ filter = () => true, ...props }) {
  const { store } = window
  const [open, setOpen] = useState(false)
  const simple = store.config.uiMode === 'simple'
  return (
    <Select
      {...props}
      open={open}
      onOpenChange={setOpen}
      showSearch
      allowClear
      optionFilterProp='label'
      placeholder={e(simple ? 'passPick' : 'profiles')}
      options={store.profiles.filter(filter).map(d => ({ label: d.name, value: d.id }))}
      popupRender={simple
        ? menu => (
          <>
            {menu}
            <Button type='link' icon={<KeyOutlined />} onClick={() => { setOpen(false); store.openPasswords() }}>{e('passManage')}</Button>
          </>
        )
        : undefined}
    />
  )
})

export const savedPasswordLabel = () => e(window.store.config.uiMode === 'simple' ? 'passSaved' : 'profiles')
