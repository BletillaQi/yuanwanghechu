import { readFile } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

const endpoint = '/__local-dev/session'
const username = 'local-dev'
const loopback = /^(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i
const localAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

export function isLocalDevelopmentRequest(req: IncomingMessage) {
  return loopback.test(req.headers.host ?? '') && localAddresses.has(req.socket.remoteAddress ?? '') &&
    !req.headers.forwarded && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host'] && !req.headers['x-real-ip']
}

export function localDevelopmentLogin(apiTarget: string): Plugin {
  return {
    name: 'local-development-login',
    apply: 'serve',
    configureServer(server) {
      const passwordFile = resolve(server.config.root, '../runtime/local-dev/.env.local-dev-password')
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== endpoint) { next(); return }
        res.setHeader('Cache-Control', 'no-store')
        const deny = (status: number) => { res.statusCode = status; res.end() }
        const host = req.headers.host ?? ''
        if (!isLocalDevelopmentRequest(req)) {
          deny(404)
          return
        }
        if (req.method !== 'GET' && req.method !== 'POST') { deny(405); return }
        if (req.method === 'POST' && (req.headers.origin !== `http://${host}` ||
          (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin'))) {
          deny(403)
          return
        }

        const password = await readFile(passwordFile, 'utf8').then(value => value.trim()).catch(() => '')
        if (!password) { deny(404); return }
        if (req.method === 'GET') { deny(204); return }

        try {
          const upstream = await fetch(`${apiTarget}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(req.headers.cookie ? { Cookie: req.headers.cookie } : {}) },
            body: JSON.stringify({ username, password }),
            signal: AbortSignal.timeout(5000),
          })
          if (!upstream.ok) { deny(upstream.status); return }
          const session = upstream.headers.get('set-cookie')
          const account = await upstream.json() as { username?: string; role?: string; mustChangePassword?: boolean }
          if (!session || account.username !== username || account.role !== 'researcher' || account.mustChangePassword !== false) {
            deny(403)
            return
          }
          res.setHeader('Set-Cookie', session)
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(account))
        } catch {
          deny(502)
        }
      })
    },
  }
}
