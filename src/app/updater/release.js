const fs = require('fs')
const path = require('path')
const { createHash } = require('crypto')
const { pipeline } = require('stream/promises')

function format (src, platform) {
  const patterns = {
    win32: /^(?:win-(?:x64|arm64)(?:-(?:portable|loose))?\.tar\.gz|win7\.tar\.gz|win-(?:x64|arm64)-installer\.exe)$/,
    darwin: /^mac(?:10)?-(?:arm64|x64)\.dmg$/,
    linux: /^linux-[a-z0-9_]+(?:-legacy)?\.(?:tar\.gz|AppImage|rpm|deb)$/
  }
  if (!patterns[platform]?.test(src)) throw new Error('Unsupported Electerm installation source: ' + src)
  return src.slice(src.indexOf('.') + 1)
}

function assetFor (release, tag, src) {
  const name = 'jmterm-' + tag.slice(1) + '-' + src
  const asset = (release.assets || []).find(a => a.name === name)
  if (release.tag_name !== tag || !asset || !/^sha256:[a-f0-9]{64}$/.test(asset.digest) || !(asset.size > 0)) {
    throw new Error('Missing release asset or SHA-256 digest for ' + name)
  }
  return asset
}

const repo = 'jmtorresr/jmterm'
const sumsFile = 'SHA256SUMS.txt'

function downloadUrl (tag, name) {
  return `https://github.com/${repo}/releases/download/${tag}/${name}`
}

// Published next to the installers, so verifying does not depend on the API,
// which refuses everybody on a shared address after 60 requests an hour.
// Releases before 6.12.1 do not have it.
async function publishedDigest (http, tag, src, name) {
  const options = { maxContentLength: 1024 * 1024 }
  try {
    const { data } = await http.get(downloadUrl(tag, sumsFile), { ...options, responseType: 'text' })
    const line = String(data).split('\n').map(l => /^([a-f0-9]{64}) [ *](.+?)\r?$/.exec(l)).find(m => m?.[2] === name)
    if (line) return line[1]
  } catch {}
  const { data } = await http.get(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, { ...options, responseType: 'json' })
  return assetFor(data, tag, src).digest.slice(7)
}

async function download (options, dir, progress) {
  const { tag, src, proxy, signal } = options
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('Invalid release tag')
  let agent
  if (proxy) {
    const Agent = /^socks/.test(proxy) ? require('socks-proxy-agent').SocksProxyAgent : require('https-proxy-agent').HttpsProxyAgent
    agent = new Agent(proxy)
  }
  const http = require('axios').create({ proxy: false, httpsAgent: agent, timeout: 60000, signal })
  const platform = src?.startsWith('win') ? 'win32' : src?.startsWith('mac') ? 'darwin' : 'linux'
  format(src, platform)
  const name = 'jmterm-' + tag.slice(1) + '-' + src
  const digest = await publishedDigest(http, tag, src, name)
  const file = path.join(dir, name)
  const { data, headers } = await http.get(downloadUrl(tag, name), { responseType: 'stream' })
  const size = Number(headers?.['content-length'])
  const hash = createHash('sha256')
  let bytes = 0
  let last = -1
  data.on('data', chunk => {
    hash.update(chunk)
    bytes += chunk.length
    if (!(size > 0)) return
    const percent = Math.min(99, Math.floor(100 * bytes / size))
    if (percent !== last) progress(percent)
    last = percent
  })
  await pipeline(data, fs.createWriteStream(file, { flags: 'wx', mode: 0o600 }), { signal })
  if (!bytes || hash.digest('hex') !== digest.toLowerCase()) {
    throw new Error('The downloaded file failed release verification')
  }
  return file
}

module.exports = { format, assetFor, download }
