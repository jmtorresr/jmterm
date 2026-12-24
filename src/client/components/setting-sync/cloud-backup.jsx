/**
 * encrypted backups in a private GitHub repository
 */
import { useEffect, useState } from 'react'
import { Alert, Button, Form, Input, Modal, Spin, Table } from 'antd'
import { CloudUploadOutlined, DisconnectOutlined, HistoryOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import message from '../common/message'
import Link from '../common/external-link'
import Password from '../common/password'
import SwitchLabel from '../common/switch'
import './cloud-backup.styl'

const e = window.translate
const newRepoUrl = 'https://github.com/new?name=jmterm-copias&visibility=private'
const newTokenUrl = 'https://github.com/settings/personal-access-tokens/new'
const time = date => dayjs(date).format('YYYY-MM-DD HH:mm')

function ConnectForm ({ run }) {
  async function connect ({ repo, token, password }) {
    await run(async () => {
      const { count } = await window.store.connectCloudBackup({ repo, token: token.trim(), password })
      message.success(e(count > 1 ? 'backupFound' : 'backupDone'))
    })
  }
  const required = [{ required: true, message: '' }]
  return (
    <Form layout='vertical' onFinish={connect} name='cloud-backup' requiredMark={false}>
      <p>{e('backupIntro')}</p>
      <ol className='cloud-backup-steps'>
        <li><Link to={newRepoUrl}>{e('backupStepRepo')}</Link></li>
        <li>
          <Link to={newTokenUrl}>{e('backupStepToken')}</Link>
          <div>{e('backupTokenHelp')}</div>
        </li>
      </ol>
      <Form.Item label={e('backupRepo')} name='repo' rules={required}>
        <Input placeholder='usuario/jmterm-copias' />
      </Form.Item>
      <Form.Item label={e('backupToken')} name='token' rules={required}>
        <Password placeholder='github_pat_…' autoComplete='off' />
      </Form.Item>
      <Form.Item
        label={e('backupPassword')}
        name='password'
        extra={e('backupPasswordHelp')}
        rules={[{ required: true, min: 12, message: e('backupError_shortPassword') }]}
      >
        <Password autoComplete='new-password' />
      </Form.Item>
      <Form.Item
        label={e('backupPasswordRepeat')}
        name='repeat'
        dependencies={['password']}
        rules={[({ getFieldValue }) => ({
          validator: (_, value) => value === getFieldValue('password')
            ? Promise.resolve()
            : Promise.reject(new Error(e('backupPasswordMismatch')))
        })]}
      >
        <Password autoComplete='new-password' />
      </Form.Item>
      <Button type='primary' htmlType='submit' className='cloud-backup-connect'>{e('backupConnect')}</Button>
    </Form>
  )
}

const rowNames = { bookmarkGroups: 'backupFolders', aiConfigs: 'AI' }
const previewColumns = [
  { title: '', dataIndex: 'name', render: name => e(rowNames[name] || name) },
  { title: e('backupNowCount'), dataIndex: 'current' },
  { title: e('backupSavedCount'), dataIndex: 'saved' },
  { title: e('backupAdded'), dataIndex: 'added' },
  { title: e('backupRemoved'), dataIndex: 'removed' },
  { title: e('backupChanged'), dataIndex: 'changed' }
]

export default function CloudBackup ({ backup }) {
  const { store } = window
  const [loading, setLoading] = useState(false)
  const [list, setList] = useState({ items: [] })
  const [preview, setPreview] = useState(null)
  const [leaving, setLeaving] = useState(false)
  const connected = !!(backup.repo && backup.token && backup.password)

  async function run (func) {
    setLoading(true)
    try {
      await func()
    } catch (err) {
      message.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleDaily = enabled => store.setCloudBackupEnabled(enabled)

  const refresh = async () => setList(await store.listCloudBackups())

  useEffect(() => {
    if (connected) run(refresh)
  }, [connected, backup.repo, backup.lastTime])

  const backupNow = () => run(async () => {
    const { unchanged } = await store.createCloudBackup()
    message.success(e(unchanged ? 'backupUnchanged' : 'backupDone'))
  })

  const restore = () => run(async () => {
    const chosen = preview
    setPreview(null)
    if (await store.restoreCloudBackup(chosen)) message.success(e('backupRestored'))
    await refresh()
  })

  const disconnect = () => run(async () => {
    setLeaving(false)
    await store.disconnectCloudBackup()
  })

  function renderConnected () {
    const columns = [
      {
        title: e('backupLast'),
        dataIndex: 'date',
        render: (date, { local }) => local ? `${time(date)} · ${e('backupLocal')}` : time(date)
      },
      { dataIndex: 'size', render: size => `${Math.max(1, Math.round(size / 1024))} KB` },
      {
        align: 'right',
        render: (_, item) => (
          <Button
            size='small'
            icon={<HistoryOutlined />}
            onClick={() => run(async () => setPreview({ date: item.date, ...await store.previewCloudBackup(item) }))}
          >
            {e('backupRestore')}
          </Button>
        )
      }
    ]
    return (
      <>
        <p>
          <Link to={`https://github.com/${backup.repo}`}>{backup.repo}</Link>
          <span className='mg2l'>{e('backupLast')}: {backup.lastTime ? time(backup.lastTime) : '-'}</span>
        </p>
        <div className='cloud-backup-actions'>
          <Button type='primary' icon={<CloudUploadOutlined />} onClick={backupNow}>{e('backupNow')}</Button>
          <Button icon={<DisconnectOutlined />} onClick={() => setLeaving(true)}>{e('backupDisconnect')}</Button>
          <SwitchLabel
            checked={!!backup.enabled}
            label={e('backupDaily')}
            onChange={handleDaily}
          />
        </div>
        {list.error && <Alert type='error' showIcon title={list.error.message} className='mg1b' />}
        <Table
          size='small'
          rowKey='name'
          showHeader={false}
          columns={columns}
          dataSource={list.items}
          pagination={{ pageSize: 5, hideOnSinglePage: true, showSizeChanger: false }}
          locale={{ emptyText: e('backupNone') }}
        />
      </>
    )
  }

  return (
    <section className='cloud-backup pd2 mg2b'>
      <h3>{e('backupTitle')}</h3>
      <Spin spinning={loading}>
        {connected ? renderConnected() : <ConnectForm run={run} />}
      </Spin>
      <Modal
        open={!!preview}
        className='cloud-backup-preview'
        title={preview && `${e('backupRestoreTitle')} ${time(preview.date)}`}
        okText={e('backupRestore')}
        cancelText={e('cancel')}
        okButtonProps={{ danger: true }}
        onOk={restore}
        onCancel={() => setPreview(null)}
        width={680}
      >
        {preview?.device && <p>{e('backupFrom')}: {preview.device}</p>}
        <Alert type='warning' showIcon title={e('backupRestoreInfo')} className='mg1b' />
        <Table size='small' rowKey='name' pagination={false} columns={previewColumns} dataSource={preview?.rows} />
      </Modal>
      <Modal
        open={leaving}
        title={e('backupDisconnect')}
        okText={e('backupDisconnect')}
        cancelText={e('cancel')}
        onOk={disconnect}
        onCancel={() => setLeaving(false)}
      >
        {e('backupDisconnectInfo')}
      </Modal>
    </section>
  )
}
