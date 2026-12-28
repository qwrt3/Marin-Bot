import { downloadMediaMessage } from '@whiskeysockets/baileys'
import pino from 'pino'

const logger = pino({ level: 'silent' })

const WRAPPERS = [
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'ephemeralMessage',
  'documentWithCaptionMessage',
  'deviceSentMessage'
]

const MEDIA_TYPES = [
  'imageMessage',
  'videoMessage',
  'audioMessage',
  'documentMessage',
  'stickerMessage'
]

function extraerContenido(message) {
  let current = message
  let esViewOnce = false
  let profundidad = 0

  while (current && typeof current === 'object' && profundidad++ < 12) {
    const wrapper = WRAPPERS.find(key => current[key]?.message)

    if (wrapper) {
      if (wrapper.startsWith('viewOnceMessage')) esViewOnce = true
      current = current[wrapper].message
      continue
    }

    const type = MEDIA_TYPES.find(key => current[key])
    if (!type) return null

    const media = current[type]
    if (media?.viewOnce === true || media?.isViewOnce === true) {
      esViewOnce = true
    }

    return { message: current, type, media, esViewOnce }
  }

  return null
}

async function descargar(message, conn) {
  return downloadMediaMessage(
    message,
    'buffer',
    {},
    {
      logger,
      reuploadRequest: conn.updateMediaMessage?.bind(conn)
    }
  )
}

const handler = async (m, { conn }) => {
  const quoted = m.quoted

  if (!quoted) {
    return m.reply('Responde directamente a una foto, video o audio de visualización única.')
  }

  // El mensaje original conserva los wrappers que smsg puede desenvolver al normalizarlo.
  const rawQuoted = m.msg?.contextInfo?.quotedMessage
  const candidates = [
    rawQuoted,
    quoted.message,
    quoted.msg ? { [quoted.mtype]: quoted.msg } : null
  ].filter(Boolean)

  let found = null

  for (const candidate of candidates) {
    const result = extraerContenido(candidate)
    if (result?.esViewOnce) {
      found = result
      break
    }
  }

  if (!found) {
    return m.reply('No pude identificar ese mensaje como contenido de visualización única. Responde al mensaje original, no a un reenvío.')
  }

  const downloadMessage = {
    key: quoted.key,
    message: found.message
  }

  let buffer = null
  let downloadError = null

  try {
    buffer = await descargar(downloadMessage, conn)
  } catch (error) {
    downloadError = error
    console.error('[readviewonce] downloadMediaMessage:', error?.stack || error)
  }

  // Respaldo con el método de descarga que expone el adaptador del bot.
  if (!buffer?.length && typeof quoted.download === 'function') {
    try {
      buffer = await quoted.download()
    } catch (error) {
      downloadError = error
      console.error('[readviewonce] quoted.download:', error?.stack || error)
    }
  }

  if (!buffer?.length) {
    console.error('[readviewonce] Descarga no disponible:', {
      type: found.type,
      messageId: quoted.key?.id,
      error: downloadError?.message || 'No se recibió contenido'
    })

    return m.reply('WhatsApp/Baileys no entregó el archivo multimedia. Puede haber llegado como no disponible, haber expirado o no estar accesible desde este dispositivo vinculado.')
  }

  const mime = found.media?.mimetype || quoted.mimetype || 'application/octet-stream'
  const caption = found.media?.caption || ''

  try {
    let payload

    switch (found.type) {
      case 'imageMessage':
        payload = { image: buffer, caption }
        break
      case 'videoMessage':
        payload = { video: buffer, caption, mimetype: mime }
        break
      case 'audioMessage':
        payload = {
          audio: buffer,
          mimetype: mime,
          ptt: Boolean(found.media?.ptt)
        }
        break
      case 'stickerMessage':
        payload = { sticker: buffer }
        break
      default:
        payload = {
          document: buffer,
          mimetype: mime,
          fileName: found.media?.fileName || `viewonce_${Date.now()}`
        }
        break
    }

    return await conn.sendMessage(m.chat, payload, { quoted: m })
  } catch (error) {
    console.error('[readviewonce] Error al reenviar:', error?.stack || error)
    return m.reply('El archivo se descargó, pero no se pudo reenviar.')
  }
}

handler.command = ['readviewonce', 'read', 'ver', 'readvo', 'reveal', 'viewonce']
handler.help = ['readvo']
handler.tags = ['tool']
handler.registered = true

export default handler
