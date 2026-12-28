import { downloadMediaMessage } from '@whiskeysockets/baileys'
import pino from 'pino'

const logger = pino({ level: 'silent' })
const CACHE_MAX = 200
const CACHE_TTL = 30 * 60 * 1000
const MEDIA_TYPES = [
  'imageMessage',
  'videoMessage',
  'ptvMessage',
  'audioMessage',
  'stickerMessage',
  'documentMessage'
]
const VIEW_ONCE_WRAPPERS = [
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension'
]
const NEUTRAL_WRAPPERS = [
  'message',
  'messageContextInfo',
  'ephemeralMessage',
  'documentWithCaptionMessage',
  'deviceSentMessage'
]

function esObjeto(value) {
  return !!value && typeof value === 'object' && !Buffer.isBuffer(value) && !(value instanceof Uint8Array)
}

function tieneDatos(media) {
  return esObjeto(media) && (
    !!media.url ||
    !!media.directPath ||
    !!media.mediaKey ||
    !!media.fileSha256 ||
    !!media.fileEncSha256 ||
    media.viewOnce === true
  )
}

function buscarMedia(node, depth = 0, envuelto = false) {
  if (!esObjeto(node) || depth > 10) return null

  for (const type of MEDIA_TYPES) {
    if (!tieneDatos(node[type])) continue

    const media = node[type]
    const viewOnce = envuelto || media.viewOnce === true || media.isViewOnce === true
    if (!viewOnce) continue

    return {
      tipo: type,
      media,
      viewOnce: true,
      descargable: !!(media.url || media.directPath)
    }
  }

  for (const key of Object.keys(node)) {
    const child = node[key]
    if (!esObjeto(child)) continue

    const isViewOnceWrapper = VIEW_ONCE_WRAPPERS.includes(key)
    const neutral = NEUTRAL_WRAPPERS.includes(key)
    const found = buscarMedia(
      child,
      depth + 1,
      envuelto || isViewOnceWrapper || (!neutral && false)
    )
    if (found) return found
  }

  return null
}

function desenvolverViewOnce(message) {
  return buscarMedia(message)
}

function cacheMap() {
  if (!global.__marinViewOnceCache) global.__marinViewOnceCache = new Map()
  return global.__marinViewOnceCache
}

function guardarViewOnce(id, data) {
  if (!id || !data) return
  const cache = cacheMap()
  cache.set(String(id), { ...data, at: Date.now() })

  for (const [key, value] of cache) {
    if (Date.now() - value.at > CACHE_TTL) cache.delete(key)
  }
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value)
}

function leerViewOnce(id) {
  if (!id) return null
  const cache = cacheMap()
  const value = cache.get(String(id))
  if (!value) return null
  if (Date.now() - value.at > CACHE_TTL) {
    cache.delete(String(id))
    return null
  }
  return value
}

function tipoDescarga(type) {
  return type === 'ptvMessage' ? 'video' : String(type || '').replace(/Message$/i, '')
}

function armarPayload(revelado, buffer) {
  if (!revelado || !buffer?.length) return null

  const { tipo, media } = revelado
  const mimetype = media?.mimetype || ''
  const caption = typeof media?.caption === 'string' ? media.caption : ''
  const withCaption = caption ? { caption } : {}
  const seconds = media?.seconds ? { seconds: media.seconds } : {}

  switch (tipo) {
    case 'imageMessage':
      return { image: buffer, mimetype: mimetype || 'image/jpeg', ...withCaption }
    case 'videoMessage':
      return {
        video: buffer,
        mimetype: mimetype || 'video/mp4',
        ...withCaption,
        ...seconds,
        ...(media?.gifPlayback ? { gifPlayback: true } : {})
      }
    case 'ptvMessage':
      return { video: buffer, ptv: true, mimetype: mimetype || 'video/mp4', ...seconds }
    case 'audioMessage':
      return {
        audio: buffer,
        mimetype: mimetype || 'audio/ogg; codecs=opus',
        ptt: media?.ptt === true,
        ...seconds
      }
    case 'stickerMessage':
      return { sticker: buffer }
    case 'documentMessage':
      return {
        document: buffer,
        mimetype: mimetype || 'application/octet-stream',
        fileName: media?.fileName || `viewonce_${Date.now()}`,
        ...withCaption
      }
    default:
      return null
  }
}

async function descargar(conn, m, quoted, revelado) {
  // Preferir el método del adaptador si existe.
  if (typeof conn.downloadM === 'function') {
    try {
      const buffer = await conn.downloadM(revelado.media, tipoDescarga(revelado.tipo), false)
      if (buffer?.length) return buffer
    } catch (error) {
      console.error('[readviewonce] conn.downloadM:', error?.message || error)
    }
  }

  // Baileys descarga el mensaje multimedia usando sus claves y mediaKey.
  try {
    const key = quoted?.key || {
      remoteJid: m.chat,
      id: m.msg?.contextInfo?.stanzaId,
      participant: m.msg?.contextInfo?.participant
    }
    const message = { key, message: { [revelado.tipo]: revelado.media } }
    const buffer = await downloadMediaMessage(message, 'buffer', {}, {
      logger,
      reuploadRequest: conn.updateMediaMessage?.bind(conn)
    })
    if (buffer?.length) return buffer
  } catch (error) {
    console.error('[readviewonce] downloadMediaMessage:', error?.stack || error)
  }

  // Último respaldo: el método serializado de la cita.
  if (quoted && typeof quoted.download === 'function') {
    try {
      const buffer = await quoted.download()
      if (buffer?.length) return buffer
    } catch (error) {
      console.error('[readviewonce] quoted.download:', error?.message || error)
    }
  }

  return null
}

// En Marin-Bot los plugins no ejecutan handler.all.
// before sí se ejecuta también en mensajes que no contienen comandos.
async function before(m) {
  const revealed = desenvolverViewOnce(m?.message)
  if (revealed) guardarViewOnce(m.key?.id, revealed)
  return false
}

const handler = async (m, { conn, isAdmin, isOwner }) => {
  if (m.isGroup && !isAdmin && !isOwner) {
    return m.reply('Solo los administradores del grupo o el owner pueden usar este comando.')
  }

  const quoted = m.quoted
  if (!quoted) {
    return m.reply('Responde directamente a una foto, video o audio de visualización única.')
  }

  const stanzaId = m.msg?.contextInfo?.stanzaId || quoted.key?.id
  const rawQuoted = m.msg?.contextInfo?.quotedMessage
  const fromQuote = desenvolverViewOnce(rawQuoted) || desenvolverViewOnce(quoted.message)
  const cached = leerViewOnce(stanzaId)

  // Prioridad al mensaje original citado; la caché sirve si Baileys ya lo normalizó.
  const revealed = fromQuote || cached
  if (!revealed) {
    return m.reply('No pude reconocer el mensaje como View Once. Responde al mensaje original, no a una captura o reenvío.')
  }

  const buffer = await descargar(conn, m, quoted, revealed)
  if (!buffer?.length) {
    return m.reply('WhatsApp/Baileys no entregó el archivo multimedia. Si el mensaje llegó como no disponible en este dispositivo, no existe contenido que el comando pueda descargar.')
  }

  const payload = armarPayload(revealed, buffer)
  if (!payload) {
    return m.reply('Ese formato multimedia todavía no es compatible con este comando.')
  }

  try {
    return await conn.sendMessage(m.chat, payload, { quoted: m })
  } catch (error) {
    console.error('[readviewonce] Error al reenviar:', error?.stack || error)
    return m.reply('El archivo se descargó, pero no se pudo reenviar.')
  }
}

handler.before = before
handler.command = ['readviewonce', 'read', 'ver', 'readvo', 'reveal', 'viewonce']
handler.help = ['readvo']
handler.tags = ['tool']
handler.registered = true

export default handler
