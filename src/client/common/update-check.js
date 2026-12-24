/**
 * check latest release for update warn
 */

import fetch from './fetch-from-server'
import { packInfo } from './constants'
import dayjs from 'dayjs'
import updateMirrors from './update-mirrors.json'
import normalizeReleaseTag from './normalize-release-tag'

async function fetchData (url, options) {
  const data = {
    action: 'fetch',
    options: {
      ...options,
      url,
      timeout: 15000
    },
    proxy: window.store.getProxySetting()
  }
  return fetch(data)
}

// github.com/<owner>/<repo>/releases -> api.github.com/repos/<owner>/<repo>
const latestReleaseUrl = packInfo.releases.replace('//github.com/', '//api.github.com/repos/') + '/latest'

function getLatestRelease () {
  return fetchData(latestReleaseUrl, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': packInfo.name }
  }).catch(() => null)
}

// The API allows 60 requests an hour for everybody behind the same address,
// so a shared network runs out of them. The website has no such limit and
// answers the version alone; the API is only the second try.
export async function getLatestReleaseVersion () {
  const site = await fetchData(packInfo.releases + '/latest', {
    headers: { Accept: 'application/json', 'User-Agent': packInfo.name }
  }).catch(() => null)
  const tag = normalizeReleaseTag(site?.tag_name) ||
    normalizeReleaseTag((await getLatestRelease())?.tag_name)
  if (tag) return { tag_name: tag }
}

export function getDownloadUrl (browserDownloadUrl, mirror) {
  if (!browserDownloadUrl || mirror === 'github' || !Object.prototype.hasOwnProperty.call(updateMirrors, mirror)) return browserDownloadUrl || ''
  const [tag, file] = browserDownloadUrl.split('/').slice(-2)
  return updateMirrors[mirror].replace('{tag}', tag).replace('{file}', file)
}

export async function getLatestReleaseInfo () {
  const { installSrc } = window.store
  const release = await getLatestRelease()
  if (!release?.tag_name) return undefined
  const asset = (release.assets || []).find(r => installSrc && r.name.endsWith('-' + installSrc))
  return {
    body: release.body || '',
    date: dayjs(release.published_at).format('YYYY-MM-DD'),
    browserDownloadUrl: asset ? asset.browser_download_url : ''
  }
}
