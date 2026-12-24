/**
 * encrypted dated backups in a private GitHub repository
 */
import equal from 'fast-deep-equal'
import copy from 'json-deep-copy'
import { notification } from '../components/common/notification'

const e = window.translate
const checkEvery = 10 * 60 * 1000

function sameDay (a, b) {
  return new Date(a).toDateString() === new Date(b).toDateString()
}

export function compareRows (current, saved) {
  const now = new Map(current.map(d => [d.id, d]))
  const then = new Map(saved.map(d => [d.id, d]))
  return {
    current: now.size,
    saved: then.size,
    added: [...then.keys()].filter(id => !now.has(id)).length,
    removed: [...now.keys()].filter(id => !then.has(id)).length,
    changed: [...then].filter(([id, row]) => now.has(id) && !equal(now.get(id), row)).length
  }
}

export default Store => {
  let busy = false
  let warned = 0

  async function exclusive (func) {
    if (busy) throw new Error(e('backupBusy'))
    busy = true
    try {
      return await func()
    } finally {
      busy = false
    }
  }

  async function call (func, extra) {
    const { store } = window
    const { repo, token, password } = store.config.cloudBackup || {}
    const { error, result } = await window.pre.runGlobalAsync('cloudBackup', func, {
      repo,
      token,
      password,
      proxy: store.getProxySetting(),
      device: window.pre.osInfo().find(r => r.k === 'hostname')?.v?.replaceAll('"', ''),
      ...extra
    })
    if (error) throw new Error(e('backupError_' + error))
    return result
  }

  function save (data) {
    const { store } = window
    store.setConfig({ cloudBackup: { ...copy(store.config.cloudBackup || {}), ...data } })
  }

  async function createBackup () {
    const { store } = window
    const data = await store.collectAllData()
    const { lastHash, configCopies } = store.config.cloudBackup
    if (configCopies) data.configCopies = await store.exportConfigCopies()
    const res = await call('create', { data, lastHash })
    const now = Date.now()
    save({ lastCheck: now, lastHash: res.hash, ...(res.unchanged ? {} : { lastTime: now }) })
    return res
  }

  Store.prototype.connectCloudBackup = conf => exclusive(async () => {
    const { store } = window
    const { repo, count } = await call('connect', conf)
    // With copies already there this may be a new computer: restoring comes
    // first, so its automatic copy waits until tomorrow.
    save({ ...conf, repo, enabled: true, lastCheck: count ? Date.now() : 0, lastHash: '', lastTime: 0 })
    if (count || !store.bookmarks.length) return { count }
    try {
      await createBackup()
    } catch (err) {
      // A token that can read but not write only shows up here.
      store.setConfig({ cloudBackup: {} })
      throw err
    }
    return { count: 1 }
  })

  Store.prototype.disconnectCloudBackup = () => exclusive(async () => {
    window.store.setConfig({ cloudBackup: {} })
  })

  Store.prototype.setCloudBackupEnabled = enabled => save({ enabled })

  Store.prototype.setCloudBackupConfigCopies = configCopies => save({ configCopies })

  Store.prototype.createCloudBackup = () => exclusive(createBackup)

  Store.prototype.listCloudBackups = async function () {
    try {
      return { items: await call('list') }
    } catch (error) {
      return { items: await call('listLocal'), error }
    }
  }

  Store.prototype.previewCloudBackup = async function ({ name, local }) {
    const { store } = window
    const backup = await call('read', { name, local })
    const { names } = store.getDataSyncNames(true)
    for (const n of names) {
      if (backup.data[n] !== undefined && !Array.isArray(backup.data[n])) throw new Error(e('backupError_corrupt'))
    }
    const rows = names
      .filter(n => backup.data[n])
      .map(n => ({ name: n, ...compareRows(copy(store.getItems(n)), backup.data[n]) }))
      .filter(row => row.current || row.saved)
    return { ...backup, rows }
  }

  Store.prototype.restoreCloudBackup = ({ data }) => exclusive(async () => {
    const { store } = window
    const current = await store.collectAllData()
    await call('createLocal', { data: current })
    // A collection the copy does not know about stays as it is.
    const done = await store.importAll({ fileContent: JSON.stringify({ ...current, ...data }) })
    if (done) await store.importConfigCopies(data.configCopies)
    save({ lastCheck: Date.now() })
    return done
  })

  Store.prototype.autoCloudBackup = async function (now = Date.now()) {
    const { store } = window
    const { enabled, lastCheck, repo, token, password } = store.config.cloudBackup || {}
    if (busy || !enabled || !repo || !token || !password || sameDay(lastCheck || 0, now)) return
    // Never push a fresh, empty install on top of the history.
    if (!store.bookmarks.length) return
    try {
      await store.createCloudBackup()
      return true
    } catch (err) {
      if (sameDay(warned, now)) return
      warned = now
      notification.error({ message: e('backupAutoFailed'), description: err.message })
    }
  }

  Store.prototype.startCloudBackup = function () {
    setInterval(() => window.store.autoCloudBackup(), checkEvery)
    setTimeout(() => window.store.autoCloudBackup(), 60 * 1000)
  }
}
