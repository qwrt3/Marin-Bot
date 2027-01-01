import express from 'express'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import QRCode from 'qrcode'
import { startSubBot, SUBS_DIR } from './lib/subbot.js'

const sessions = new Map()
const creationAttempts = new Map()
const PORT = 3030
const API_KEY = 'eed0515463fbfe38273021ec9944d3c4edb88c16035231da48360c300d927012'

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

export function createPairServer() {
  if (!API_KEY) {
    console.warn('[PairServer] PAIR_API_KEY no configurada; servidor de vinculación desactivado.')
    return null
  }

  fs.mkdirSync(SUBS_DIR, { recursive: true })
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '16kb' }))
  app.use('/api', authorized)

  app.post('/api/pair-code', rateLimit, async (req, res) => {
    try {
      const phone = String(req.body?.phone || '').replace(/\D/g, '')
      if (!/^\d{8,15}$/.test(phone)) {
        return jsonError(res, 400, 'Número inválido: usa de 8 a 15 dígitos con código de país.')
      }

      const sessionFolder = path.join(SUBS_DIR, phone)
      if (fs.existsSync(path.join(sessionFolder, 'creds.json'))) {
        return jsonError(res, 409, 'Ese número ya tiene una sesión de sub-bot guardada. Usa la sesión existente o elimínala antes de volver a vincular.')
      }

      const active = (global.conns || []).find(sock =>
        sock?.isSubBot && String(sock.userId || '').replace(/\D/g, '') === phone
      )
      if (active) {
        return jsonError(res, 409, 'Ese número ya tiene un sub-bot activo.')
      }

      const sessionId = newSessionId()
      const entry = { sessionId, phone, status: 'connecting', qr: null, sock: null, code: null }
      sessions.set(sessionId, entry)

      let resolveCode
      let rejectCode
      const codePromise = new Promise((resolve, reject) => {
        resolveCode = resolve
        rejectCode = reject
      })
      entry.pairingPromise = codePromise

      entry.sock = await startSubBot({
        mainSock: global.client,
        phone,
        isCode: true,
        fromCommand: false,
        silent: true,
        onPairingQr: qr => {
          entry.qr = qr
          entry.status = 'pairing_ready'
        },
        onPairingCode: rawCode => {
          const pairingCode = String(rawCode ?? '')
            .replace(/[^a-z0-9]/gi, '')
            .toUpperCase()
            .slice(0, 8)

          if (pairingCode.length !== 8) {
            const error = new Error(`Baileys devolvió un código de longitud inesperada (${pairingCode.length}/8).`)
            entry.status = 'error'
            rejectCode(error)
            return
          }

          entry.code = pairingCode.match(/.{4}/g).join('-')
          entry.status = 'code_generated'
          resolveCode(entry.code)
        },
        onPairingError: error => {
          entry.status = 'error'
          rejectCode(error)
        }
      })

      entry.sock.ev.on('connection.update', ({ connection }) => {
        if (connection === 'open') {
          entry.status = 'connected'
          entry.qr = null
        } else if (connection === 'close' && entry.status !== 'connected') {
          entry.status = 'disconnected'
        }
      })

      const timeout = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('WhatsApp no preparó la vinculación a tiempo. Inténtalo más tarde.')), 30000)
      })
      const code = await Promise.race([codePromise, timeout])
      return res.json({ code, sessionId })
    } catch (error) {
      console.error('[PairServer] pair-code:', error?.message || error)
      return jsonError(res, 502, error.message || 'No se pudo generar el código.')
    }
  })

  app.get('/api/qr', async (req, res) => {
    try {
      const sessionId = String(req.query.session || '')
      const entry = getSession(sessionId)
      if (!entry) return jsonError(res, 404, 'Sesión no encontrada.')
      const qrDataUrl = entry.qr ? await QRCode.toDataURL(entry.qr, { width: 320, margin: 2 }) : null
      return res.json({ sessionId, status: entry.status, qrDataUrl })
    } catch (error) {
      console.error('[PairServer] qr:', error?.message || error)
      return jsonError(res, 500, 'No se pudo generar el QR.')
    }
  })

  app.get('/api/status/:sessionId', (req, res) => {
    const entry = getSession(req.params.sessionId)
    if (!entry) return jsonError(res, 404, 'Sesión no encontrada.')
    return res.json({ status: entry.status })
  })

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[PairServer] HTTP escuchando en 0.0.0.0:${PORT}`)
  })
  return server
}
