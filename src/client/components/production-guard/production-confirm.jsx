/**
 * Asks before something reaches several terminals and one is production.
 *
 * It does not use Modal.confirm: that one runs the action on any enter or
 * space, and the enter that submitted the command may still be held down. Here
 * cancel has the focus.
 */

import { useEffect, useRef } from 'react'
import { auto } from 'manate/react'
import Modal from '../common/modal'
import createName from '../../common/create-title'
import './production-guard.styl'

const e = window.translate

// the open request. `cmd` can be a React element, which must not become reactive
// store data, so the store only gets a counter that says whether to render.
let request = null
let count = 0

/**
 * @param {Array} targets from getRunTargets
 * @param {string|undefined} cmd left out when confirming a broadcast
 * @returns {Promise<boolean>}
 */
export function confirmProduction (targets, cmd) {
  request?.resolve(false)
  return new Promise(resolve => {
    request = {
      resolve,
      cmd,
      targets: targets.map(({ tab, production }) => ({
        id: tab.id,
        title: `${tab.tabCount}. ${createName(tab)}`,
        production
      }))
    }
    window.store.productionConfirm = ++count
  })
}

function finish (ok) {
  const current = request
  request = null
  window.store.productionConfirm = 0
  current?.resolve(ok)
}

function ConfirmDialog ({ cmd, targets }) {
  const cancel = useRef(null)
  const broadcast = cmd === undefined

  useEffect(() => {
    cancel.current.focus()
  }, [])

  const footer = (
    <div className='custom-modal-footer-buttons'>
      <button
        type='button'
        ref={cancel}
        className='custom-modal-cancel-btn'
        onClick={() => finish(false)}
      >
        {e('cancel')}
      </button>
      <button
        type='button'
        className='production-confirm-run'
        onClick={() => finish(true)}
      >
        {e(broadcast ? 'productionConfirmEnable' : 'productionConfirmRun')}
      </button>
    </div>
  )
  return (
    <Modal
      open
      nativeDialog
      className='production-confirm'
      title={e('productionConfirmTitle')}
      onCancel={() => finish(false)}
      footer={footer}
    >
      <p>{e(broadcast ? 'productionConfirmBroadcast' : 'productionConfirmCommand')}</p>
      {!broadcast && <pre className='production-confirm-cmd'>{cmd}</pre>}
      <ul className='production-confirm-targets'>
        {targets.map(t => (
          <li key={t.id}>
            {t.title}
            {t.production && <span className='production-tag'>{e('production')}</span>}
          </li>
        ))}
      </ul>
    </Modal>
  )
}

export default auto(function ProductionConfirm ({ store }) {
  const { productionConfirm } = store
  return productionConfirm
    ? <ConfirmDialog key={productionConfirm} cmd={request.cmd} targets={request.targets} />
    : null
})
