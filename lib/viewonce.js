import { downloadContentFromMessage, downloadMediaMessage, extractMessageContent } from '@whiskeysockets/baileys'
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

const VIEW_ONCE_WRAPPERS = new Set([
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension'
])

const NEUTRAL_WRAPPERS = new Set([
  'message',
  'messageContextInfo',
  'ephemeralMessage',
  'documentWithCaptionMessage',
  'deviceSentMessage'
])

function isObject(value) {
  return !!value && typeof value === 'object' &&
    !Buffer.isBuffer(value) && !(value instanceof Uint8Array)
}

function hasMediaData(media) {
  return isObject(media) && (
    !!media.url ||
    !!media.directPath ||
    !!media.mediaKey ||
    !!media.fileSha256 ||
    !!media.fileEncSha256 ||
    media.viewOnce === true ||
    media.isViewOnce === true
  )
}

function findViewOnce(node, depth = 0, wrapped = false) {
  if (!isObject(node) || depth > 12) return null

  for (const type of MEDIA_TYPES) {
    const media = node[type]
    if (!hasMediaData(media)) continue

    const isViewOnce = wrapped || media.viewOnce === true || media.isViewOnce === true
    if (!isViewOnce) continue

    return {
      type,
      media,
      viewOnce: true
    }
  }

  for (const [key, child] of Object.entries(node)) {
    if (!isObject(child)) continue

    const nextWrapped = wrapped || VIEW_ONCE_WRAPPERS.has(key)
    if (NEUTRAL_WRAPPERS.has(key) || nextWrapped) {
      const found = findViewOnce(child, depth + 1, nextWrapped)
      if (found) return found
    }
  }

  return null
}

function getCache() {
  if (!(global.__marinViewOnceCache instanceof Map)) {
    global.__marinViewOnceCache = new Map()
  }
  return global.__marinViewOnceCache
}

function pruneCache(cache) {
  const now = Date.now()
  for (const [id, item] of cache) {
    if (now - item.savedAt > CACHE_TTL) cache.delete(id)
  }
  while (cache.size > CACHE_MAX) {
    cache.delete(cache.keys().next().value)
  }
}

/**
 * Detecta y conserva los metadatos de un mensaje View Once entrante.
 * Debe ejecutarse desde handler.before, antes de que se pierda el wrapper.
 */
export function captureViewOnce(message, messageId, key) {
  if (!messageId) return false

  const found = findViewOnce(message)
  if (!found) return false

  const cache = getCache()
  cache.set(String(messageId), {
    ...found,
    rawMessage: message,
    key: key ? { ...key } : null,
    savedAt: Date.now()
  })
  pruneCache(cache)
  return true
}

export function detectViewOnce(message) {
  return findViewOnce(message)
}

export function getViewOnce(messageId) {
  if (!messageId) return null

  const cache = getCache()
  pruneCache(cache)
  return cache.get(String(messageId)) || null
}

export async function downloadViewOnce(conn, message, quoted) {
  if (!message?.media || !message?.type) return null

  const getMediaType = type => {
    if (type === 'ptvMessage') return 'video'
    return type.replace(/Message$/i, '').toLowerCase()
  }

  // Método principal: extraer el contenido real y descargarlo como stream,
  // siguiendo el flujo compatible con Baileys usado por Shin-MD.
  try {
    const source = message.rawMessage || quoted?.message || {
      [message.type]: message.media
    }
    const content = extractMessageContent(source)
    const contentType = content
      ? MEDIA_TYPES.find(type => content[type])
      : null
    const mediaType = contentType || message.type
    const mediaMessage = content?.[mediaType] || message.media
    const stream = await downloadContentFromMessage(
      mediaMessage,
      getMediaType(mediaType)
    )

    if (stream) {
      const chunks = []
      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      }
      const buffer = Buffer.concat(chunks)
      if (buffer.length) return buffer
    }
  } catch (error) {
    console.error('[readviewonce] downloadContentFromMessage:', error?.stack || error)
  }

  // Respaldo: adaptador propio del bot, si existe.
  if (typeof conn?.downloadM === 'function') {
    try {
      const buffer = await conn.downloadM(
        message.media,
        getMediaType(message.type),
        false
      )
      if (buffer?.length) return buffer
    } catch (error) {
      console.error('[readviewonce] downloadM:', error?.message || error)
    }
  }

  // Último respaldo: descargar el mensaje completo con Baileys.
  try {
    const key = message.key || quoted?.key
    const originalMessage = message.rawMessage
      ? { key, message: message.rawMessage }
      : quoted?.key && quoted?.message
        ? { key: quoted.key, message: quoted.message }
        : { key, message: { [message.type]: message.media } }

    if (!key?.remoteJid || !key?.id) {
      throw new Error('Faltan remoteJid o id del mensaje original')
    }

    const buffer = await downloadMediaMessage(
      originalMessage,
      'buffer',
      {},
      {
        logger,
        reuploadRequest: typeof conn?.updateMediaMessage === 'function'
          ? conn.updateMediaMessage.bind(conn)
          : undefined
      }
    )

    if (buffer?.length) return buffer
  } catch (error) {
    console.error('[readviewonce] downloadMediaMessage:', error?.stack || error)
  }

  if (typeof quoted?.download === 'function') {
    try {
      const buffer = await quoted.download()
      if (buffer?.length) return buffer
    } catch (error) {
      console.error('[readviewonce] quoted.download:', error?.message || error)
    }
  }

  return null
}

export function buildViewOncePayload(message, buffer) {
  if (!message?.media || !Buffer.isBuffer(buffer) || !buffer.length) return null

  const media = message.media
  const mimetype = media.mimetype || ''
  const caption = typeof media.caption === 'string' ? media.caption : ''
  const withCaption = caption ? { caption } : {}
  const seconds = media.seconds ? { seconds: media.seconds } : {}

  switch (message.type) {
    case 'imageMessage':
      return { image: buffer, mimetype: mimetype || 'image/jpeg', ...withCaption }

    case 'videoMessage':
      return {
        video: buffer,
        mimetype: mimetype || 'video/mp4',
        ...withCaption,
        ...seconds,
        ...(media.gifPlayback ? { gifPlayback: true } : {})
      }

    case 'ptvMessage':
      return { video: buffer, ptv: true, mimetype: mimetype || 'video/mp4', ...seconds }

    case 'audioMessage':
      return {
        audio: buffer,
        mimetype: mimetype || 'audio/ogg; codecs=opus',
        ptt: media.ptt === true,
        ...seconds
      }

    case 'stickerMessage':
      return { sticker: buffer }

    case 'documentMessage':
      return {
        document: buffer,
        mimetype: mimetype || 'application/octet-stream',
        fileName: media.fileName || `viewonce_${Date.now()}`,
        ...withCaption
      }

    default:
      return null
  }
}
