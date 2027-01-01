import express from 'express'
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  Browsers
} from '@whiskeysockets/baileys'
import pino from 'pino'
import QRCode from 'qrcode'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'

const logger = pino({ level: 'silent' })
const sessions = new Map()\nconst creationAttempts = new Map()
const sessionsDir = path.resolve(process.cwd(), 'sessions')
const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 3000)
const API_KEY = process.env.PAIR_API_KEY || ''

function jsonError(res, status, error) {
  return res.status(status).json({ error })
}

function authorized(req, res, next) {
  const supplied = String(req.headers['x-api-key'] || '')
  if (!API_KEY || supplied.length !== API_KEY.length ||
      !crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(API_KEY))) {
    return jsonError(res, 401, 'Unauthorized')
  }
  next()
}

function rateLimit(req, res, next) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim()
  const now = Date.now()
  const recent = (creationAttempts.get(ip) || []).filter(time => now - time < 60_000)
  if (recent.length >= 5) return jsonError(res, 429, 'Demasiadas solicitudes. Espera un minuto e inténtalo de nuevo.')
  recent.push(now)
  creationAttempts.set(ip, recent)
  next()
}

function newSessionId() {
  return crypto.randomBytes(12).toString('hex')
}

function getSession(id) {
  return sessions.get(String(id || ''))
}

async function connectSession(sessionId, onReadySocket) {
  const dir = path.join(sessionsDir, sessionId)
  fs.mkdirSync(dir, { recursive: true })

  const entry = sessions.get(sessionId) || {
    sessionId, status: 'connecting', qr: null, sock: null,
    ready: false, pairingPromise: null
  }
  sessions.set(sessionId, entry)
  entry.status = entry.ready ? 'connected' : 'connecting'

  const { state, saveCreds } = await useMultiFileAuthState(dir)
  const { version } = await fetchLatestBaileysVersion()
  const sock = makeWASocket({
    version,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger)
    },
    logger,
    browser: Browsers.macOS('Chrome'),
    printQRInTerminal: false,
    markOnlineOnConnect: false,
    syncFullHistory: false
  })

  entry.sock = sock
  sock.ev.on('creds.update', saveCreds)
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      entry.qr = qr
      if (!state.creds.registered) entry.status = 'qr'
    }
    if (connection === 'connecting') entry.status = 'connecting'
    if (connection === 'open') {
      entry.status = 'connected'
      entry.qr = null
      if (!entry.ready) {
        entry.ready = true
        try {
          await onReadySocket(sock, sessionId)
        } catch (error) {
          console.error('[Pairing onReadySocket]', sessionId, error)
        }
      }
    }
    if (connection === 'close') {
      entry.ready = false
      const code = lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        entry.status = 'logged_out'
        entry.qr = null
        return
      }
      entry.status = 'reconnecting'
      setTimeout(() => {
        if (sessions.get(sessionId) === entry && entry.status === 'reconnecting') {
          connectSession(sessionId, onReadySocket).catch(error => {
            console.error('[Pairing reconnect]', sessionId, error)
            entry.status = 'reconnecting'
          })
        }
      }, 3000)
    }
  })
  return entry
}

export function createPairServer({ onReadySocket }) {
  if (!API_KEY) {
    console.warn('[PairServer] PAIR_API_KEY no configurada; servidor de vinculación desactivado.')
    return null
  }
  if (typeof onReadySocket !== 'function') throw new TypeError('onReadySocket debe ser una función')

  fs.mkdirSync(sessionsDir, { recursive: true })
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '16kb' }))
  app.use('/api', authorized)

  app.post('/api/pair-code', rateLimit, async (req, res) => {
    try {
      const phone = String(req.body?.phone || '').replace(/\D/g, '')
      if (!/^\d{8,15}$/.test(phone)) return jsonError(res, 400, 'Número inválido: usa de 8 a 15 dígitos con código de país.')
      const sessionId = newSessionId()
      const entry = await connectSession(sessionId, onReadySocket)
      entry.status = 'connecting'
      entry.pairingPromise = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Tiempo agotado al solicitar el código.')), 30000)
        const request = async () => {
          try {
            const raw = await entry.sock.requestPairingCode(phone)
            clearTimeout(timer)
            const code = String(raw).replace(/\D/g, '').slice(0, 8)
            if (code.length !== 8) throw new Error('WhatsApp devolvió un código inválido.')
            resolve(code.match(/.{4}/g).join('-'))
          } catch (error) {
            clearTimeout(timer)
            reject(error)
          }
        }
        setTimeout(request, 1800)
      })
      const code = await entry.pairingPromise
      res.json({ code, sessionId })
    } catch (error) {
      console.error('[PairServer] pair-code:', error)
      jsonError(res, 502, error.message || 'No se pudo generar el código.')
    }
  })

  app.get('/api/qr', (req, res, next) => req.query.session ? next() : rateLimit(req, res, next), async (req, res) => {
    try {
      let sessionId = String(req.query.session || '')
      let entry = sessionId ? getSession(sessionId) : null
      if (!entry && sessionId) return jsonError(res, 404, 'Sesión no encontrada.')
      if (!entry) {
        sessionId = newSessionId()
        entry = await connectSession(sessionId, onReadySocket)
      }
      const qrDataUrl = entry.qr ? await QRCode.toDataURL(entry.qr, { width: 320, margin: 2 }) : null
      res.json({ sessionId, status: entry.status, qrDataUrl })
    } catch (error) {
      console.error('[PairServer] qr:', error)
      jsonError(res, 500, 'No se pudo generar el QR.')
    }
  })

  app.get('/api/status/:sessionId', (req, res) => {
    const entry = getSession(req.params.sessionId)
    if (!entry) return jsonError(res, 404, 'Sesión no encontrada.')
    res.json({ status: entry.status })
  })

  // Reanudar sesiones guardadas tras reiniciar el contenedor.
  for (const name of fs.readdirSync(sessionsDir, { withFileTypes: true })) {
    if (name.isDirectory() && /^[a-f0-9]{24}$/.test(name.name)) {
      connectSession(name.name, onReadySocket).catch(error =>
        console.error('[PairServer] restore:', name.name, error))
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[PairServer] HTTP escuchando en 0.0.0.0:${PORT}`)
  })
  return server
}
