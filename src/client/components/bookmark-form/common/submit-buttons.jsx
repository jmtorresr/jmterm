/**
 * Common submit buttons component for bookmark forms
 * A sticky action bar: test on the left, save/connect actions on the right,
 * with "save and connect" as the single primary action.
 */
import React from 'react'
import { Button } from 'antd'
import {
  ExperimentOutlined,
  LinkOutlined,
  PlusOutlined,
  SaveOutlined,
  ThunderboltOutlined
} from '@ant-design/icons'

const e = window.translate

export default function SubmitButtons ({
  onSave,
  onSaveAndCreateNew,
  onConnect,
  onTestConnection,
  testing,
  simple
}) {
  return (
    <div className='bf-actions'>
      <Button
        className='bf-action-test'
        icon={<ExperimentOutlined />}
        loading={testing}
        onClick={onTestConnection}
      >
        {e('testConnection')}
      </Button>
      {!simple && (
        <Button icon={<LinkOutlined />} onClick={onConnect}>
          {e('connect')}
        </Button>
      )}
      {!simple && (
        <Button icon={<PlusOutlined />} onClick={onSaveAndCreateNew}>
          {e('saveAndCreateNew')}
        </Button>
      )}
      <Button icon={<SaveOutlined />} onClick={onSave}>
        {e('save')}
      </Button>
      <Button type='primary' htmlType='submit' icon={<ThunderboltOutlined />}>
        {e('saveAndConnect')}
      </Button>
    </div>
  )
}
