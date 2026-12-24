const http = require('http')

// The few GitHub endpoints backups use, kept in memory.
module.exports = async function fakeGithub (token = 'fake-token') {
  const state = { private: true, files: new Map(), conflicts: 0, readOnly: false, requests: [] }
  const server = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    state.requests.push({ method: req.method, url: req.url, body })
    const send = (status, data) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(typeof data === 'string' ? data : JSON.stringify(data))
    }
    if (req.headers.authorization !== `Bearer ${token}`) return send(401, {})
    if (req.url === '/repos/me/copias') return send(200, { private: state.private })
    const base = '/repos/me/copias/contents/backups'
    if (!req.url.startsWith(base)) return send(404, {})
    const name = req.url.slice(base.length + 1)
    if (req.method === 'GET' && !name) {
      if (!state.files.size) return send(404, {})
      return send(200, [...state.files].map(([name, text]) => ({ type: 'file', name, sha: 'sha-' + name, size: text.length })))
    }
    if (req.method === 'GET') return state.files.has(name) ? send(200, state.files.get(name)) : send(404, {})
    if (state.readOnly) return send(403, {})
    if (state.conflicts-- > 0) return send(409, {})
    const data = JSON.parse(body)
    if (req.method === 'PUT') {
      state.files.set(name, Buffer.from(data.content, 'base64').toString())
      return send(201, {})
    }
    if (data.sha !== 'sha-' + name) return send(409, {})
    state.files.delete(name)
    send(200, {})
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return {
    state,
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => { server.closeAllConnections(); server.close() }
  }
}
