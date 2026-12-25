/**
 * Profile selector component for config-driven forms
 * Allows selecting from available profiles with filtering
 */
import React from 'react'
import { Form } from 'antd'
import { formItemLayout } from '../../../common/form-layout'
import SavedPasswordSelect, { savedPasswordLabel } from '../../saved-passwords/saved-password-select'
import { authTypeMap } from '../../../common/constants'

const FormItem = Form.Item

export default function ProfileItem ({ form, profileFilter = (d) => d }) {
  const handleChange = (value) => {
    // applyProfile only resolves credentials when authType is 'profiles',
    // selecting a profile here means bookmark auth should come from it
    form?.setFieldsValue({
      authType: value ? authTypeMap.profiles : authTypeMap.password
    })
  }

  return (
    <FormItem
      {...formItemLayout}
      label={savedPasswordLabel()}
      name='profile'
      hasFeedback
    >
      <SavedPasswordSelect filter={profileFilter} onChange={handleChange} />
    </FormItem>
  )
}
