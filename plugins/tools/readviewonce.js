import {
  downloadContentFromMessage,
  downloadMediaMessage,
  extractMessageContent
} from '@whiskeysockets/baileys'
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

function collectMedia(node, depth = 0, wrapped = false, output = []) {
  if (!isObject(node) || depth > 15) return output

  for (const type of MEDIA_TYPES) {
    const media = node[type]
    if (hasMediaData(media)) {
      output.push({
        type,
        media,
        viewOnce: wrapped || media.viewOnce === true || media.isViewOnce === true,
        hasUrl: !!media.url,
        hasDirectPath: !!media.directPath
      })
    }
  }

  for (const [key, child] of Object.entries(node)) {
    if (!isObject(child) || key === 'contextInfo') continue
    const nextWrapped = wrapped || VIEW_ONCE_WRAPPERS.has(key)
    if (NEUTRAL_WRAPPERS.has(key) || nextWrapped) {
      collectMedia(child, depth + 1, nextWrapped, output)
    }
  }

  return output
}

function findViewOnce(node) {
  const candidates = collectMedia(node).filter(item => item.viewOnce)
  // Prioriza el objeto que sí conserva los datos de descarga.
  return candidates.find(item => item.hasUrl || item.hasDirectPath) ||
    candidates[0] || null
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

function captureViewOnce(message, messageId, key) {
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

function getViewOnce(messageId) {
  if (!messageId) return null
  const cache = getCache()
  pruneCache(cache)
  return cache.get(String(messageId)) || null
}

async function downloadViewOnce(conn, message, quoted) {
  if (!message?.media || !message?.type) return null

  const getMediaType = type => type === 'ptvMessage'
    ? 'video'
    : type.replace(/Message$/i, '').toLowerCase()

  // Método principal: extraer el contenido y descargarlo como stream.
  try {
    const source = message.rawMessage || quoted?.message || {
      [message.type]: message.media
    }
    const extracted = extractMessageContent(source)
    const candidates = [
      ...collectMedia(source),
      ...collectMedia(extracted)
    ]
    const candidate = candidates.find(item =>
      item.type === message.type && (item.hasUrl || item.hasDirectPath)
    ) || candidates.find(item => item.hasUrl || item.hasDirectPath) ||
      candidates.find(item => item.type === message.type) || candidates[0]
    const mediaType = candidate?.type || message.type
    const mediaMessage = candidate?.media || message.media

    if (!mediaMessage?.url && !mediaMessage?.directPath) {
      throw new Error(
        'El mensaje original llegó sin url/directPath. ' +
        'Se conserva mediaKey: ' + Boolean(mediaMessage?.mediaKey) +
        ', fileSha256: ' + Boolean(mediaMessage?.fileSha256) +
        ', fileEncSha256: ' + Boolean(mediaMessage?.fileEncSha256)
      )
    }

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

  // Respaldo del adaptador propio del bot.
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

  // Último respaldo: descargar el mensaje original completo.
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

function buildViewOncePayload(message, buffer) {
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

async function before(m) {
  // Captura el mensaje raw antes de que el normalizador quite el wrapper.
  captureViewOnce(m?.message, m?.key?.id, m?.key)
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
  const fromQuote = findViewOnce(rawQuoted)
  const cached = getViewOnce(stanzaId)
  const revealed = cached || fromQuote

  if (!revealed) {
    return m.reply('No pude reconocer el mensaje como View Once. Responde al mensaje original, no a una captura o reenvío.')
  }

  const downloadData = {
    ...revealed,
    remoteJid: quoted.key?.remoteJid || m.chat,
    id: stanzaId,
    participant: quoted.key?.participant
  }

  const buffer = await downloadViewOnce(conn, downloadData, quoted)
  if (!buffer?.length) {
    return m.reply('WhatsApp/Baileys no entregó el archivo multimedia. Si el mensaje llegó como no disponible en este dispositivo, no existe contenido que el comando pueda descargar.')
  }

  const payload = buildViewOncePayload(revealed, buffer)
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
