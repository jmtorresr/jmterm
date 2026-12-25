/**
 * Network tools: which devices answer, open ports, route and wake on LAN
 */

import { useEffect, useRef, useState } from 'react'
import { auto } from 'manate/react'
import { Alert, Button, Input, Tabs } from 'antd'
import { DeleteOutlined, PoweroffOutlined } from '@ant-design/icons'
import Modal from '../common/modal'
import message from '../common/message'
import { safeGetItemJSON, safeSetItemJSON } from '../../common/safe-local-storage'
import {
  addPing, maxHosts, maxPorts, portNames, readHosts, readPorts, traceRoute, usualPorts
} from '../../common/net-tools.js'
import './net-tools.styl'

const e = window.translate
const wakeKey = 'wake-devices'
const pingsAtOnce = 16
const pingEvery = 2000
const call = (...args) => window.pre.runGlobalAsync(...args)
const time = ms => ms == null ? '' : `${ms < 1 ? '<1' : Math.round(ms)} ms`

function useWork () {
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const work = useRef(null)
  useEffect(() => () => work.current?.abort(), [])
  async function start (fn) {
    const abort = new AbortController()
    work.current = abort
    setError('')
    setRunning(true)
    try {
      await fn(abort.signal)
    } catch (err) {
      if (!abort.signal.aborted) setError(err.message)
    } finally {
      if (work.current === abort) setRunning(false)
    }
  }
  return { running, error, setError, start, stop: () => { work.current?.abort(); setRunning(false) } }
}

const badList = ({ bad, many }, max) => many
  ? e('netTooMany').replace('{n}', max)
  : bad ? e('netBad').replace('{x}', bad) : ''

function Go ({ work, label, onStart, disabled }) {
  return work.running
    ? <Button onClick={() => work.stop()}>{e('netStop')}</Button>
    : <Button type='primary' disabled={disabled} onClick={onStart}>{label}</Button>
}

const Problem = ({ text }) => text ? <Alert type='error' showIcon title={text} /> : null

function Ping ({ host }) {
  const [text, setText] = useState(host)
  const [rows, setRows] = useState([])
  const work = useWork()

  function handleStart () {
    const list = readHosts(text)
    if (list.bad || list.many) return work.setError(badList(list, maxHosts))
    setRows(list.hosts.map(host => ({ host })))
    work.start(async signal => {
      while (!signal.aborted) {
        const began = Date.now()
        const left = [...list.hosts]
        await Promise.all(Array.from({ length: pingsAtOnce }, async () => {
          while (left.length && !signal.aborted) {
            const host = left.shift()
            const res = await call('netPing', host)
            if (signal.aborted) return
            if (res.error === 'noping') throw new Error(e('netNoPing'))
            setRows(old => old.map(r => r.host === host ? { host, res: addPing(r.res, res) } : r))
          }
        }))
        await new Promise(resolve => setTimeout(resolve, Math.max(200, pingEvery - (Date.now() - began))))
      }
    })
  }

  const asked = rows.filter(r => r.res)
  return (
    <>
      <div className='net-row'>
        <Input.TextArea
          autoSize={{ minRows: 1, maxRows: 4 }} aria-label={e('netHosts')} placeholder={e('netHostsHelp')}
          value={text} disabled={work.running} onChange={event => setText(event.target.value)}
        />
        <Go work={work} label={e('netPing')} disabled={!text.trim()} onStart={handleStart} />
      </div>
      <Problem text={work.error} />
      {asked.length > 0 && (
        <p>{e('netAnswering').replace('{n}', asked.filter(r => r.res.ok).length).replace('{all}', rows.length)}</p>
      )}
      <div className='net-list'>
        {rows.map(({ host, res }) => (
          <div key={host} className='net-line net-ping'>
            <i className={'simple-dot ' + (res ? res.ok ? 'success' : 'error' : 'processing')} />
            <b>{host}</b>
            <span>{res && (res.ok ? time(res.ms) || e('netAnswers') : e('netSilent'))}</span>
            <small>
              {res?.timed > 0 && `${e('netAverage')} ${time(res.sum / res.timed)} · `}
              {res && e('netLost').replace('{n}', res.lost).replace('{all}', res.sent)}
            </small>
          </div>
        ))}
      </div>
    </>
  )
}

function Ports ({ host }) {
  const [target, setTarget] = useState(host)
  const [text, setText] = useState(usualPorts)
  const [res, setRes] = useState(null)
  const work = useWork()

  function handleStart () {
    const { hosts, ...bad } = readHosts(target)
    const list = readPorts(text)
    const problem = badList(bad, 1) || (hosts.length !== 1 ? e('netOneHost') : '') || badList(list, maxPorts)
    if (problem) return work.setError(problem)
    setRes(null)
    work.start(async signal => {
      const { ports } = await call('netPorts', hosts[0], list.ports)
      if (!signal.aborted) setRes(ports)
    })
  }

  const open = res?.filter(p => p.state === 'open')
  const count = state => res.filter(p => p.state === state).length
  return (
    <>
      <div className='net-row'>
        <Input aria-label={e('netHost')} placeholder={e('netHost')} value={target} onChange={event => setTarget(event.target.value)} />
        <Input aria-label={e('netPorts')} placeholder='22, 80, 8000-8010' value={text} onChange={event => setText(event.target.value)} />
        <Go work={work} label={e('netCheck')} disabled={!target.trim() || !text.trim()} onStart={handleStart} />
      </div>
      <Problem text={work.error} />
      {res && (
        <p>
          {e('netPortsResult').replace('{open}', open.length).replace('{closed}', count('closed')).replace('{silent}', count('silent'))}
        </p>
      )}
      <div className='net-list'>
        {open?.map(({ port }) => (
          <div key={port} className='net-line net-port'>
            <i className='simple-dot success' /><b>{port}</b><span>{portNames[port]}</span>
          </div>
        ))}
      </div>
    </>
  )
}

function Route ({ host }) {
  const [target, setTarget] = useState(host)
  const [hops, setHops] = useState([])
  const [end, setEnd] = useState('')
  const work = useWork()

  function handleStart () {
    const { hosts, ...bad } = readHosts(target)
    const problem = badList(bad, 1) || (hosts.length !== 1 ? e('netOneHost') : '')
    if (problem) return work.setError(problem)
    setHops([])
    setEnd('')
    work.start(async signal => {
      const why = await traceRoute({
        host: hosts[0],
        signal,
        ping: async (...args) => {
          const res = await call('netPing', ...args)
          if (res.error === 'noping') throw new Error(e('netNoPing'))
          return res
        },
        onHop: hop => setHops(old => [...old, hop])
      })
      setEnd(why)
    })
  }

  return (
    <>
      <div className='net-row'>
        <Input
          aria-label={e('netHost')} placeholder={e('netHost')} value={target} disabled={work.running}
          onChange={event => setTarget(event.target.value)}
        />
        <Go work={work} label={e('netTrace')} disabled={!target.trim()} onStart={handleStart} />
      </div>
      <Problem text={work.error} />
      {(work.running || end) && <p role='status'>{e(work.running ? 'netTracing' : 'netTrace_' + end)}</p>}
      <div className='net-list'>
        {hops.map(({ hop, from, ms, ok }) => (
          <div key={hop} className='net-line net-hop'>
            <small>{hop}</small><b>{from || '*'}</b><span>{from ? time(ms) : e('netSilent')}</span>
            <small>{ok && e('netTarget')}</small>
          </div>
        ))}
      </div>
    </>
  )
}

function Wake () {
  const [list, setList] = useState(() => safeGetItemJSON(wakeKey, []))
  const [mac, setMac] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  function save (next) {
    setList(next)
    safeSetItemJSON(wakeKey, next)
  }

  async function wake (item) {
    setError('')
    const res = await call('netWake', item.mac)
    if (res.error) {
      setError(e('netWake_' + res.error))
      return false
    }
    message.success(e('netWakeSent'))
    return true
  }

  async function handleNew () {
    const item = { mac: mac.trim(), name: name.trim() }
    if (!await wake(item)) return
    save([item, ...list.filter(d => d.mac !== item.mac)])
    setMac('')
    setName('')
  }

  return (
    <>
      <div className='net-row'>
        <Input aria-label='MAC' placeholder='MAC: 00:11:22:33:44:55' value={mac} onChange={event => setMac(event.target.value)} />
        <Input aria-label={e('name')} placeholder={e('name')} value={name} onChange={event => setName(event.target.value)} />
        <Button type='primary' icon={<PoweroffOutlined />} disabled={!mac.trim()} onClick={handleNew}>{e('netWakeUp')}</Button>
      </div>
      <Problem text={error} />
      <p>{e('netWakeHelp')}</p>
      <div className='net-list'>
        {list.map(item => (
          <div key={item.mac} className='net-line net-wake'>
            <b>{item.name || item.mac}</b><span>{item.name && item.mac}</span>
            <Button size='small' icon={<PoweroffOutlined />} onClick={() => wake(item)}>{e('netWakeUp')}</Button>
            <Button
              size='small' type='text' icon={<DeleteOutlined />} title={e('del')} aria-label={e('del')}
              onClick={() => save(list.filter(d => d.mac !== item.mac))}
            />
          </div>
        ))}
      </div>
    </>
  )
}

export default auto(function NetTools ({ store }) {
  const host = store.netToolsHost
  return (
    <Modal
      open width='min(680px, 94vw)' className='net-tools' maskClosable={false}
      title={e('netTitle')} onCancel={store.handleCloseNetTools}
    >
      <Tabs
        items={[
          { key: 'ping', label: 'Ping', children: <Ping host={host} /> },
          { key: 'ports', label: e('netPorts'), children: <Ports host={host} /> },
          { key: 'route', label: e('netRoute'), children: <Route host={host} /> },
          { key: 'wake', label: e('netWakeTab'), children: <Wake /> }
        ]}
      />
    </Modal>
  )
})
