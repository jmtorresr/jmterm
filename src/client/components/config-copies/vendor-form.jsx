/**
 * A brand of the user's own: its name and what to type on it
 */

import { useState } from 'react'
import { Button, Input } from 'antd'
import { commandLines } from '../../common/config-copies.js'

const e = window.translate

export default function VendorForm ({ vendor, onSave, onCancel }) {
  const [name, setName] = useState(vendor.name)
  const [commands, setCommands] = useState(vendor.commands)
  const lines = commandLines(commands)
  const ready = name.trim() && lines.length

  function handleSubmit (event) {
    event.preventDefault()
    if (ready) onSave({ ...vendor, name: name.trim(), commands: lines.join('\n') })
  }

  return (
    <form className='config-vendor-form' onSubmit={handleSubmit}>
      <label>
        <span>{e('copiesVendorName')}</span>
        <Input autoFocus value={name} maxLength={80} onChange={event => setName(event.target.value)} />
      </label>
      <label>
        <span>{e('copiesVendorCommands')}</span>
        <Input.TextArea
          rows={3} value={commands} spellCheck={false}
          placeholder={'terminal length 0\nshow running-config'}
          onChange={event => setCommands(event.target.value)}
        />
      </label>
      <p>{e('copiesVendorHelp')}</p>
      <div className='config-vendor-buttons'>
        <Button onClick={onCancel}>{e('cancel')}</Button>
        <Button type='primary' htmlType='submit' disabled={!ready}>{e('save')}</Button>
      </div>
    </form>
  )
}
